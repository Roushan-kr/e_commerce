import path from 'node:path';
import { addCartItem, clearCart, submitCheckout } from '@ecommerce/commerce';
import {
  and,
  createDb,
  eq,
  merchantOrders,
  merchants,
  ne,
  products,
  shippingRateQuotes,
  users,
} from '@ecommerce/db';
import { initiateOrderPayment, verifyAndSettlePayment } from '@ecommerce/payments';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MockShippingProvider,
  ShippingError,
  assignShipmentAwb,
  calculateSuborderRates,
  cancelSuborderShipment,
  createSuborderShipment,
  getMerchantShipmentDetail,
  getOrderTrackingForCustomer,
  listMerchantPickupAddresses,
  listShipmentNdrs,
  processShippingWebhook,
  reconcileCodCollection,
  recordCodCollection,
  recordCodRemittance,
  resolveNdrRecord,
  scheduleShipmentPickup,
  signMockShippingWebhook,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Shipping Rates, Multi-Merchant Shipments, Tracking & COD', () => {
  const db = createDb(databaseUrl);

  let customerId: string;
  let m1Id: string;
  let m2Id: string;
  let m3Id: string;
  let p1Id: string;
  let p2Id: string;
  let p3Id: string;

  const address = {
    line1: '100 Indiranagar',
    city: 'Bengaluru',
    state: 'KA',
    postalCode: '560038',
    country: 'IN',
  };

  beforeAll(async () => {
    const [cust] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'customer@example.com'))
      .limit(1);
    const [m1] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant1')).limit(1);
    const [m2] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant2')).limit(1);
    const [m3] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant3')).limit(1);
    if (!cust || !m1 || !m2 || !m3) {
      throw new Error('Seed data missing. Run `pnpm db:seed` first.');
    }

    customerId = cust.id;
    m1Id = m1.id;
    m2Id = m2.id;
    m3Id = m3.id;

    const getProduct = async (merchantId: string) => {
      const [p] = await db
        .select()
        .from(products)
        .where(
          and(
            eq(products.merchantId, merchantId),
            eq(products.status, 'active'),
            ne(products.slug, 'limited-edition-test'),
          ),
        )
        .limit(1);
      if (!p) throw new Error(`Missing product for ${merchantId}`);
      if (p.stockQuantity - p.reservedQuantity < 10) {
        await db
          .update(products)
          .set({ stockQuantity: p.reservedQuantity + 20 })
          .where(eq(products.id, p.id));
      }
      return p.id;
    };

    p1Id = await getProduct(m1Id);
    p2Id = await getProduct(m2Id);
    p3Id = await getProduct(m3Id);
  });

  afterAll(async () => {
    await clearCart(db, { customerId });
  });

  it('validates serviceability, dimensions, weight, and COD vs prepaid rates', async () => {
    const provider = new MockShippingProvider();

    expect(
      (
        await provider.checkServiceability({
          pickupPostalCode: '560100',
          deliveryPostalCode: '000000',
          weightGrams: 500,
          isCod: false,
        })
      ).serviceable,
    ).toBe(false);

    expect(
      (
        await provider.checkServiceability({
          pickupPostalCode: '560100',
          deliveryPostalCode: '999999',
          weightGrams: 500,
          isCod: false,
        })
      ).serviceable,
    ).toBe(false);

    const prepaid = await provider.calculateRates({
      pickupPostalCode: '560100',
      deliveryPostalCode: '560038',
      lengthCm: 20,
      breadthCm: 15,
      heightCm: 10,
      weightGrams: 500,
      declaredValuePaise: 100000,
      isCod: false,
    });
    const cod = await provider.calculateRates({
      pickupPostalCode: '560100',
      deliveryPostalCode: '560038',
      lengthCm: 20,
      breadthCm: 15,
      heightCm: 10,
      weightGrams: 500,
      declaredValuePaise: 100000,
      isCod: true,
    });

    expect(prepaid.length).toBe(2);
    expect(cod[0]!.shippingCostPaise).toBeGreaterThan(prepaid[0]!.shippingCostPaise);
  });

  it('creates 3 independent shipments for a 3-merchant order, processes webhooks, NDR/RTO, and isolates tenants', async () => {
    await clearCart(db, { customerId });
    await addCartItem(db, { customerId }, p1Id, 1);
    await addCartItem(db, { customerId }, p2Id, 1);
    await addCartItem(db, { customerId }, p3Id, 1);

    const checkout = await submitCheckout(db, {
      identity: { customerId },
      customerName: 'Three Merchant Buyer',
      customerEmail: 'customer@example.com',
      customerPhone: '9876543210',
      shippingAddress: address,
    });
    expect(checkout.merchantOrderCount).toBe(3);

    const suborders = await db
      .select()
      .from(merchantOrders)
      .where(eq(merchantOrders.orderId, checkout.orderId));

    const sub1 = suborders.find((s) => s.merchantId === m1Id)!;
    const sub2 = suborders.find((s) => s.merchantId === m2Id)!;
    const sub3 = suborders.find((s) => s.merchantId === m3Id)!;

    const [addr1] = await listMerchantPickupAddresses(db, m1Id);
    const [addr2] = await listMerchantPickupAddresses(db, m2Id);
    const [addr3] = await listMerchantPickupAddresses(db, m3Id);

    // Unpaid prepaid order cannot create shipment
    await expect(
      createSuborderShipment(db, {
        merchantId: m1Id,
        merchantOrderId: sub1.id,
        pickupAddressId: addr1!.id,
        lengthCm: 20,
        breadthCm: 15,
        heightCm: 10,
        weightGrams: 500,
      }),
    ).rejects.toThrowError(/paid/i);

    // Complete payment
    const { attempt } = await initiateOrderPayment(db, {
      orderId: checkout.orderId,
      idempotencyKey: `shp-pay-${Date.now()}`,
      identity: { customerId },
    });
    await verifyAndSettlePayment(db, {
      paymentAttemptId: attempt.id,
      identity: { customerId },
      simulateOutcome: 'succeeded',
    });

    // Calculate rates & test expired quote rejection
    const { quotes } = await calculateSuborderRates(db, {
      merchantId: m1Id,
      merchantOrderId: sub1.id,
      pickupAddressId: addr1!.id,
      lengthCm: 20,
      breadthCm: 15,
      heightCm: 10,
      weightGrams: 500,
    });
    expect(quotes.length).toBe(2);

    // Expire quote[1] and verify rejection
    await db
      .update(shippingRateQuotes)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(shippingRateQuotes.id, quotes[1]!.id));

    await expect(
      createSuborderShipment(db, {
        merchantId: m1Id,
        merchantOrderId: sub1.id,
        pickupAddressId: addr1!.id,
        quoteId: quotes[1]!.id,
        lengthCm: 20,
        breadthCm: 15,
        heightCm: 10,
        weightGrams: 500,
      }),
    ).rejects.toThrowError(/expired/i);

    // Create 3 independent shipments
    const s1 = await createSuborderShipment(db, {
      merchantId: m1Id,
      merchantOrderId: sub1.id,
      pickupAddressId: addr1!.id,
      quoteId: quotes[0]!.id,
      lengthCm: 20,
      breadthCm: 15,
      heightCm: 10,
      weightGrams: 500,
    });
    const s2 = await createSuborderShipment(db, {
      merchantId: m2Id,
      merchantOrderId: sub2.id,
      pickupAddressId: addr2!.id,
      lengthCm: 25,
      breadthCm: 20,
      heightCm: 10,
      weightGrams: 700,
    });
    const s3 = await createSuborderShipment(db, {
      merchantId: m3Id,
      merchantOrderId: sub3.id,
      pickupAddressId: addr3!.id,
      lengthCm: 30,
      breadthCm: 20,
      heightCm: 15,
      weightGrams: 1000,
    });

    // Duplicate shipment creation rejected
    await expect(
      createSuborderShipment(db, {
        merchantId: m1Id,
        merchantOrderId: sub1.id,
        pickupAddressId: addr1!.id,
        lengthCm: 20,
        breadthCm: 15,
        heightCm: 10,
        weightGrams: 500,
      }),
    ).rejects.toThrowError(/already exists/i);

    // Cross-merchant authorization check
    await expect(getMerchantShipmentDetail(db, m2Id, s1.id)).rejects.toThrowError(/not found/i);

    // Assign AWBs and schedule pickups
    const awb1 = await assignShipmentAwb(db, { merchantId: m1Id, shipmentId: s1.id });
    const awb2 = await assignShipmentAwb(db, { merchantId: m2Id, shipmentId: s2.id });
    await assignShipmentAwb(db, { merchantId: m3Id, shipmentId: s3.id });

    expect(awb1.awbCode).toBeTruthy();
    expect(awb2.awbCode).not.toBe(awb1.awbCode);

    await scheduleShipmentPickup(db, { merchantId: m1Id, shipmentId: s1.id });
    await scheduleShipmentPickup(db, { merchantId: m2Id, shipmentId: s2.id });

    // Cancel shipment 3 independently without affecting s1 or s2
    const cancelledS3 = await cancelSuborderShipment(db, {
      merchantId: m3Id,
      shipmentId: s3.id,
    });
    expect(cancelledS3.status).toBe('cancelled');

    // Forged shipping webhook rejected
    const wh1Body = JSON.stringify({
      eventId: `shp-evt-1-${Date.now()}`,
      eventType: 'PICKED_UP',
      awbCode: awb1.awbCode,
      status: 'picked_up',
      description: 'Picked up from warehouse',
    });
    await expect(
      processShippingWebhook(db, {
        providerName: 'mock',
        rawBody: wh1Body,
        headers: { 'x-mock-shipping-signature': 'invalid' },
      }),
    ).rejects.toThrowError(ShippingError);

    // Deliver shipment 1 via valid signed webhooks + duplicate idempotency
    const sendMockEvent = async (awb: string, status: string, desc: string) => {
      const body = JSON.stringify({
        eventId: `evt-${awb}-${status}-${Date.now()}`,
        eventType: status.toUpperCase(),
        awbCode: awb,
        status,
        description: desc,
      });
      return processShippingWebhook(db, {
        providerName: 'mock',
        rawBody: body,
        headers: { 'x-mock-shipping-signature': signMockShippingWebhook(body) },
      });
    };

    const resPicked = await sendMockEvent(awb1.awbCode!, 'picked_up', 'Picked up');
    expect(resPicked.status).toBe('processed');
    await sendMockEvent(awb1.awbCode!, 'in_transit', 'In transit');
    await sendMockEvent(awb1.awbCode!, 'out_for_delivery', 'Out for delivery');
    await sendMockEvent(awb1.awbCode!, 'delivered', 'Delivered to customer');

    // Shipment 2 goes to NDR -> RTO
    await sendMockEvent(awb2.awbCode!, 'picked_up', 'Picked up');
    await sendMockEvent(awb2.awbCode!, 'in_transit', 'In transit');
    await sendMockEvent(awb2.awbCode!, 'ndr', 'Customer unavailable');

    const ndrs = await listShipmentNdrs(db, m2Id, s2.id);
    expect(ndrs.length).toBe(1);

    await resolveNdrRecord(db, {
      merchantId: m2Id,
      shipmentId: s2.id,
      ndrId: ndrs[0]!.id,
      resolution: 'return_to_origin',
      resolutionNotes: 'Customer unreachable after 3 attempts',
    });

    await sendMockEvent(awb2.awbCode!, 'rto_delivered', 'Returned to merchant');

    const s1Detail = await getMerchantShipmentDetail(db, m1Id, s1.id);
    const s2Detail = await getMerchantShipmentDetail(db, m2Id, s2.id);
    expect(s1Detail.shipment.status).toBe('delivered');
    expect(s2Detail.shipment.status).toBe('rto_delivered');

    // Customer tracking check + cross-customer rejection
    const tracking = await getOrderTrackingForCustomer(db, checkout.orderId, { customerId });
    expect(tracking.merchantShipments.length).toBe(3);

    await expect(
      getOrderTrackingForCustomer(db, checkout.orderId, { guestTokenHash: 'other-customer' }),
    ).rejects.toThrowError(/access/i);
  });

  it('tracks COD collections, discrepancies, partial/full remittance, and duplicate remittance idempotency', async () => {
    await clearCart(db, { customerId });
    await addCartItem(db, { customerId }, p1Id, 1);

    const checkout = await submitCheckout(db, {
      identity: { customerId },
      customerName: 'COD Buyer',
      customerEmail: 'customer@example.com',
      customerPhone: '9876543210',
      shippingAddress: address,
    });

    const [sub] = await db
      .select()
      .from(merchantOrders)
      .where(eq(merchantOrders.orderId, checkout.orderId))
      .limit(1);
    const [addr] = await listMerchantPickupAddresses(db, m1Id);

    const codShipment = await createSuborderShipment(db, {
      merchantId: m1Id,
      merchantOrderId: sub!.id,
      pickupAddressId: addr!.id,
      lengthCm: 15,
      breadthCm: 15,
      heightCm: 10,
      weightGrams: 400,
      isCod: true,
    });

    // Under-collection flags discrepancy
    const under = await recordCodCollection(db, {
      shipmentId: codShipment.id,
      collectedCodPaise: sub!.subtotalPaise - 100,
      providerReference: 'cod_col_1',
    });
    expect(under.collectionStatus).toBe('discrepancy');

    // Partial remittance
    const part = await recordCodRemittance(db, {
      shipmentId: codShipment.id,
      remittedAmountPaise: 1000,
      providerReference: 'rem_1',
    });
    expect(part.collectionStatus).toBe('partially_remitted');

    // Duplicate remittance reference is idempotent
    const dupRem = await recordCodRemittance(db, {
      shipmentId: codShipment.id,
      remittedAmountPaise: 1000,
      providerReference: 'rem_1',
    });
    expect(dupRem.remittedCodPaise).toBe(1000);

    // Final remittance
    await recordCodRemittance(db, {
      shipmentId: codShipment.id,
      remittedAmountPaise: sub!.subtotalPaise - 1000,
      providerReference: 'rem_2',
    });

    const recon = await reconcileCodCollection(db, codShipment.id);
    expect(recon.outstandingPaise).toBe(0);
    expect(recon.collectionStatus).toBe('remitted');
  });
});
