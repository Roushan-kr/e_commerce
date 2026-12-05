import {
  type Database,
  and,
  desc,
  eq,
  merchantOrders,
  merchantPickupAddresses,
  orderItems,
  orders,
  shipmentEvents,
  shipments,
  shippingPackages,
  shippingRateQuotes,
} from '@ecommerce/db';
import { createCodCollectionForShipment } from './cod';
import { getConfiguredShippingProvider, getShippingProviderByName } from './rates';
import { ALLOWED_SHIPMENT_TRANSITIONS, ShippingError, type ShippingProvider } from './types';

export async function listMerchantShipments(db: Database, merchantId: string) {
  return db
    .select({
      shipment: shipments,
      merchantOrderNumber: merchantOrders.merchantOrderNumber,
    })
    .from(shipments)
    .innerJoin(merchantOrders, eq(shipments.merchantOrderId, merchantOrders.id))
    .where(eq(shipments.merchantId, merchantId))
    .orderBy(desc(shipments.createdAt));
}

export async function getMerchantShipmentDetail(
  db: Database,
  merchantId: string,
  shipmentId: string,
) {
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, shipmentId), eq(shipments.merchantId, merchantId)))
    .limit(1);

  if (!shipment) {
    throw new ShippingError('NOT_FOUND', 404, 'Shipment not found');
  }

  const events = await db
    .select()
    .from(shipmentEvents)
    .where(eq(shipmentEvents.shipmentId, shipment.id))
    .orderBy(desc(shipmentEvents.eventTimestamp));

  return { shipment, events };
}

export async function createSuborderShipment(
  db: Database,
  input: {
    merchantId: string;
    merchantOrderId: string;
    pickupAddressId: string;
    quoteId?: string;
    courierCode?: string;
    lengthCm: number;
    breadthCm: number;
    heightCm: number;
    weightGrams: number;
    isCod?: boolean;
    provider?: ShippingProvider;
  },
) {
  if (input.lengthCm <= 0 || input.breadthCm <= 0 || input.heightCm <= 0 || input.weightGrams <= 0) {
    throw new ShippingError('VALIDATION_ERROR', 400, 'Package dimensions and weight must be positive');
  }

  const [orderRow] = await db
    .select({ suborder: merchantOrders, order: orders })
    .from(merchantOrders)
    .innerJoin(orders, eq(merchantOrders.orderId, orders.id))
    .where(
      and(
        eq(merchantOrders.id, input.merchantOrderId),
        eq(merchantOrders.merchantId, input.merchantId),
      ),
    )
    .limit(1);

  if (!orderRow) {
    throw new ShippingError('NOT_FOUND', 404, 'Merchant suborder not found');
  }

  if (!input.isCod && orderRow.order.paymentStatus !== 'paid') {
    throw new ShippingError(
      'CONFLICT',
      409,
      'Prepaid order must be paid before creating a shipment',
    );
  }

  const [existingShipment] = await db
    .select({ id: shipments.id })
    .from(shipments)
    .where(eq(shipments.merchantOrderId, orderRow.suborder.id))
    .limit(1);

  if (existingShipment) {
    throw new ShippingError(
      'CONFLICT',
      409,
      'A shipment already exists for this merchant suborder',
    );
  }

  const [pickup] = await db
    .select()
    .from(merchantPickupAddresses)
    .where(
      and(
        eq(merchantPickupAddresses.id, input.pickupAddressId),
        eq(merchantPickupAddresses.merchantId, input.merchantId),
      ),
    )
    .limit(1);

  if (!pickup) {
    throw new ShippingError('NOT_FOUND', 404, 'Pickup address not found');
  }

  let selectedCourierCode = input.courierCode ?? 'MOCK_SURFACE';
  let selectedCourierName = 'Mock Surface Logistics';
  let shippingCostPaise = 0;

  if (input.quoteId) {
    const [quote] = await db
      .select()
      .from(shippingRateQuotes)
      .where(
        and(
          eq(shippingRateQuotes.id, input.quoteId),
          eq(shippingRateQuotes.merchantOrderId, orderRow.suborder.id),
        ),
      )
      .limit(1);

    if (!quote) {
      throw new ShippingError('NOT_FOUND', 404, 'Shipping rate quote not found');
    }
    if (quote.expiresAt.getTime() <= Date.now()) {
      throw new ShippingError('QUOTE_EXPIRED', 409, 'Shipping rate quote has expired');
    }

    selectedCourierCode = quote.courierCode;
    selectedCourierName = quote.courierName;
    shippingCostPaise = quote.shippingCostPaise;
  }

  const provider = input.provider ?? getConfiguredShippingProvider();
  const svc = await provider.checkServiceability({
    pickupPostalCode: pickup.postalCode,
    deliveryPostalCode: orderRow.order.shippingAddress.postalCode,
    weightGrams: input.weightGrams,
    isCod: Boolean(input.isCod),
  });
  if (!svc.serviceable) {
    throw new ShippingError('UNSERVICEABLE', 400, svc.reason ?? 'Route is not serviceable');
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.merchantOrderId, orderRow.suborder.id));

  const providerResult = await provider.createShipment({
    merchantOrderNumber: orderRow.suborder.merchantOrderNumber,
    pickup: {
      name: pickup.contactName,
      phone: pickup.contactPhone,
      addressLine1: pickup.addressLine1,
      city: pickup.city,
      state: pickup.state,
      postalCode: pickup.postalCode,
      countryCode: pickup.countryCode,
    },
    delivery: {
      name: orderRow.order.customerName,
      email: orderRow.order.customerEmail,
      phone: orderRow.order.customerPhone,
      addressLine1: orderRow.order.shippingAddress.line1,
      city: orderRow.order.shippingAddress.city,
      state: orderRow.order.shippingAddress.state,
      postalCode: orderRow.order.shippingAddress.postalCode,
      countryCode: orderRow.order.shippingAddress.country,
    },
    packageDetails: {
      lengthCm: input.lengthCm,
      breadthCm: input.breadthCm,
      heightCm: input.heightCm,
      weightGrams: input.weightGrams,
      declaredValuePaise: orderRow.suborder.subtotalPaise,
    },
    items: items.map((i) => ({
      name: i.productName,
      sku: i.productSku ?? i.productSlug,
      quantity: i.quantity,
      unitPricePaise: i.unitPricePaise,
    })),
    courierCode: selectedCourierCode,
    isCod: Boolean(input.isCod),
    codAmountPaise: input.isCod ? orderRow.suborder.subtotalPaise : 0,
  });

  return db.transaction(async (tx) => {
    const [pkg] = await tx
      .insert(shippingPackages)
      .values({
        merchantOrderId: orderRow.suborder.id,
        merchantId: input.merchantId,
        pickupAddressId: pickup.id,
        packageReference: `${orderRow.suborder.merchantOrderNumber}-PKG1`,
        lengthCm: input.lengthCm,
        breadthCm: input.breadthCm,
        heightCm: input.heightCm,
        weightGrams: input.weightGrams,
        declaredValuePaise: orderRow.suborder.subtotalPaise,
      })
      .returning();

    if (!pkg) throw new Error('Failed to create shipping package');

    const [createdShipment] = await tx
      .insert(shipments)
      .values({
        merchantOrderId: orderRow.suborder.id,
        merchantId: input.merchantId,
        shippingPackageId: pkg.id,
        provider: provider.name,
        providerOrderId: providerResult.providerOrderId,
        providerShipmentId: providerResult.providerShipmentId,
        courierName: selectedCourierName,
        status: 'shipment_created',
        shippingCostPaise,
        customerShippingChargePaise: orderRow.suborder.shippingPaise,
        currency: 'INR',
      })
      .returning();

    if (!createdShipment) throw new Error('Failed to create shipment');

    if (input.isCod) {
      await createCodCollectionForShipment(tx, {
        shipmentId: createdShipment.id,
        merchantOrderId: orderRow.suborder.id,
        expectedCodPaise: orderRow.suborder.subtotalPaise,
        provider: provider.name,
      });
    }

    return createdShipment;
  });
}

export async function assignShipmentAwb(
  db: Database,
  input: {
    merchantId: string;
    shipmentId: string;
    courierCode?: string;
    provider?: ShippingProvider;
  },
) {
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, input.shipmentId), eq(shipments.merchantId, input.merchantId)))
    .limit(1);

  if (!shipment) {
    throw new ShippingError('NOT_FOUND', 404, 'Shipment not found');
  }
  if (shipment.awbCode) {
    return shipment;
  }
  if (!ALLOWED_SHIPMENT_TRANSITIONS[shipment.status].includes('awb_assigned')) {
    throw new ShippingError(
      'INVALID_TRANSITION',
      409,
      `Cannot assign AWB from status ${shipment.status}`,
    );
  }
  if (!shipment.providerShipmentId) {
    throw new ShippingError('CONFLICT', 409, 'Provider shipment ID missing');
  }

  const provider = input.provider ?? getShippingProviderByName(shipment.provider);
  const awb = await provider.generateAwb({
    providerShipmentId: shipment.providerShipmentId,
    courierCode: input.courierCode,
  });
  const label = provider.capabilities.supportsLabel
    ? await provider.generateLabel({ providerShipmentId: shipment.providerShipmentId })
    : { labelUrl: undefined };

  const [updated] = await db
    .update(shipments)
    .set({
      awbCode: awb.awbCode,
      courierName: awb.courierName,
      trackingUrl: awb.trackingUrl,
      labelUrl: label.labelUrl ?? shipment.labelUrl,
      status: 'awb_assigned',
      updatedAt: new Date(),
    })
    .where(eq(shipments.id, shipment.id))
    .returning();

  return updated ?? shipment;
}

export async function scheduleShipmentPickup(
  db: Database,
  input: {
    merchantId: string;
    shipmentId: string;
    provider?: ShippingProvider;
  },
) {
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, input.shipmentId), eq(shipments.merchantId, input.merchantId)))
    .limit(1);

  if (!shipment) {
    throw new ShippingError('NOT_FOUND', 404, 'Shipment not found');
  }
  if (!ALLOWED_SHIPMENT_TRANSITIONS[shipment.status].includes('pickup_scheduled')) {
    throw new ShippingError(
      'INVALID_TRANSITION',
      409,
      `Cannot schedule pickup from status ${shipment.status}`,
    );
  }
  if (!shipment.providerShipmentId) {
    throw new ShippingError('CONFLICT', 409, 'Provider shipment ID missing');
  }

  const provider = input.provider ?? getShippingProviderByName(shipment.provider);
  await provider.schedulePickup({ providerShipmentId: shipment.providerShipmentId });

  const [updated] = await db
    .update(shipments)
    .set({ status: 'pickup_scheduled', updatedAt: new Date() })
    .where(eq(shipments.id, shipment.id))
    .returning();

  return updated ?? shipment;
}

export async function cancelSuborderShipment(
  db: Database,
  input: {
    merchantId: string;
    shipmentId: string;
    provider?: ShippingProvider;
  },
) {
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, input.shipmentId), eq(shipments.merchantId, input.merchantId)))
    .limit(1);

  if (!shipment) {
    throw new ShippingError('NOT_FOUND', 404, 'Shipment not found');
  }
  if (shipment.status === 'cancelled') {
    return shipment;
  }
  if (!ALLOWED_SHIPMENT_TRANSITIONS[shipment.status].includes('cancelled')) {
    throw new ShippingError(
      'INVALID_TRANSITION',
      409,
      `Cannot cancel shipment in status ${shipment.status}`,
    );
  }

  const provider = input.provider ?? getShippingProviderByName(shipment.provider);
  if (shipment.providerOrderId) {
    await provider.cancelShipment({
      providerOrderId: shipment.providerOrderId,
      awbCode: shipment.awbCode,
    });
  }

  const [updated] = await db
    .update(shipments)
    .set({ status: 'cancelled', cancelledAt: new Date(), updatedAt: new Date() })
    .where(eq(shipments.id, shipment.id))
    .returning();

  return updated ?? shipment;
}
