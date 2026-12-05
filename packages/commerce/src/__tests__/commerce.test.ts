import path from 'node:path';
import {
  and,
  createDb,
  eq,
  inventoryMovements,
  merchantOrders,
  merchants,
  ne,
  orders,
  products,
  users,
} from '@ecommerce/db';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CommerceError,
  addCartItem,
  calculateCommissionPaise,
  clearCart,
  expireStaleReservations,
  generateGuestCartToken,
  getCartSummary,
  getCustomerOrderById,
  getMerchantSuborderById,
  hashGuestCartToken,
  mergeGuestCartIntoCustomerCart,
  simulateMockPayment,
  submitCheckout,
  transitionMerchantSuborderStatus,
  updateCartItemQuantity,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Commission calculation', () => {
  it('calculates integer paise commissions with half-up rounding', () => {
    expect(calculateCommissionPaise(100000, 1000)).toEqual({
      subtotalEligiblePaise: 100000,
      commissionRateBps: 1000,
      commissionPaise: 10000,
      merchantAmountPaise: 90000,
    });

    // 105 * 1000 / 10000 = 10.5 -> rounds half-up to 11
    expect(calculateCommissionPaise(105, 1000).commissionPaise).toBe(11);
    expect(calculateCommissionPaise(105, 1000).merchantAmountPaise).toBe(94);

    // 0% and 100% bounds
    expect(calculateCommissionPaise(50000, 0).commissionPaise).toBe(0);
    expect(calculateCommissionPaise(50000, 10000).merchantAmountPaise).toBe(0);
  });
});

describe('Cart, Inventory, Multi-Merchant Checkout & Orders', () => {
  const db = createDb(databaseUrl);

  let m1Id: string;
  let m2Id: string;
  let pendingMerchantId: string;
  let customerId: string;
  let m1ProductId: string;
  let m2ProductId: string;
  let pendingProductId: string;
  let limitedStockProductId: string;

  const address = {
    line1: '123 MG Road',
    city: 'Bengaluru',
    state: 'KA',
    postalCode: '560001',
    country: 'IN',
  };

  beforeAll(async () => {
    const [m1] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant1')).limit(1);
    const [m2] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant2')).limit(1);
    const [pending] = await db
      .select()
      .from(merchants)
      .where(eq(merchants.slug, 'pendingstore'))
      .limit(1);
    const [cust] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'customer@example.com'))
      .limit(1);

    if (!m1 || !m2 || !pending || !cust) {
      throw new Error('Seed data missing. Run `pnpm db:seed` first.');
    }

    m1Id = m1.id;
    m2Id = m2.id;
    pendingMerchantId = pending.id;
    customerId = cust.id;

    const [p1] = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.merchantId, m1Id),
          eq(products.status, 'active'),
          ne(products.slug, 'limited-edition-test'),
        ),
      )
      .limit(1);
    const [p2] = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.merchantId, m2Id),
          eq(products.status, 'active'),
          ne(products.slug, 'limited-edition-test'),
        ),
      )
      .limit(1);
    const [pp] = await db
      .select()
      .from(products)
      .where(eq(products.merchantId, pendingMerchantId))
      .limit(1);

    if (!p1 || !p2 || !pp) throw new Error('Seeded products missing.');

    if (p1.stockQuantity - p1.reservedQuantity < 10) {
      await db
        .update(products)
        .set({ stockQuantity: p1.reservedQuantity + 20 })
        .where(eq(products.id, p1.id));
    }
    if (p2.stockQuantity - p2.reservedQuantity < 10) {
      await db
        .update(products)
        .set({ stockQuantity: p2.reservedQuantity + 20 })
        .where(eq(products.id, p2.id));
    }

    m1ProductId = p1.id;
    m2ProductId = p2.id;
    pendingProductId = pp.id;

    // Create/reset a dedicated 1-unit stock product for concurrency test
    const [existingLimited] = await db
      .select()
      .from(products)
      .where(and(eq(products.merchantId, m1Id), eq(products.slug, 'limited-edition-test')))
      .limit(1);

    if (existingLimited) {
      await db
        .update(products)
        .set({ stockQuantity: 1, reservedQuantity: 0, status: 'active' })
        .where(eq(products.id, existingLimited.id));
      limitedStockProductId = existingLimited.id;
    } else {
      const [inserted] = await db
        .insert(products)
        .values({
          merchantId: m1Id,
          title: 'Limited Edition Test Item',
          slug: 'limited-edition-test',
          sku: 'TEST-LIM-001',
          pricePaise: 10000,
          stockQuantity: 1,
          reservedQuantity: 0,
          status: 'active',
          isActive: true,
        })
        .returning();
      limitedStockProductId = inserted!.id;
    }
  });

  afterAll(async () => {
    await clearCart(db, { customerId });
  });

  it('persists guest cart, rejects invalid items, and merges into customer cart', async () => {
    const guestHash = hashGuestCartToken(generateGuestCartToken());

    await expect(addCartItem(db, { guestTokenHash: guestHash }, pendingProductId, 1)).rejects.toThrowError(
      CommerceError,
    );
    await expect(addCartItem(db, { guestTokenHash: guestHash }, m1ProductId, 0)).rejects.toThrowError(
      CommerceError,
    );

    const summary = await addCartItem(db, { guestTokenHash: guestHash }, m1ProductId, 2);
    expect(summary.itemCount).toBe(2);
    expect(summary.merchantGroups.length).toBe(1);

    await updateCartItemQuantity(db, { guestTokenHash: guestHash }, summary.items[0]!.itemId, 1);
    const updated = await getCartSummary(db, { guestTokenHash: guestHash });
    expect(updated.itemCount).toBe(1);

    await clearCart(db, { customerId });
    await mergeGuestCartIntoCustomerCart(db, guestHash, customerId);

    const customerCart = await getCartSummary(db, { customerId });
    expect(customerCart.itemCount).toBe(1);
    expect(customerCart.items[0]!.productId).toBe(m1ProductId);

    const guestAfterMerge = await getCartSummary(db, { guestTokenHash: guestHash });
    expect(guestAfterMerge.itemCount).toBe(0);
    await clearCart(db, { customerId });
  });

  it('creates one parent order and two merchant suborders with commission snapshots, then commits on mock payment', async () => {
    await clearCart(db, { customerId });
    await addCartItem(db, { customerId }, m1ProductId, 1);
    await addCartItem(db, { customerId }, m2ProductId, 2);

    const [p1Before] = await db.select().from(products).where(eq(products.id, m1ProductId));
    const idempotencyKey = `idem-${Date.now()}-${Math.random()}`;

    const result = await submitCheckout(db, {
      identity: { customerId },
      customerName: 'Demo Customer',
      customerEmail: 'customer@example.com',
      customerPhone: '9876543210',
      shippingAddress: address,
      idempotencyKey,
    });

    expect(result.merchantOrderCount).toBe(2);
    expect(result.status).toBe('pending_payment');

    // Duplicate checkout with same idempotencyKey returns the exact same order
    const duplicate = await submitCheckout(db, {
      identity: { customerId },
      customerName: 'Demo Customer',
      customerEmail: 'customer@example.com',
      customerPhone: '9876543210',
      shippingAddress: address,
      idempotencyKey,
    });
    expect(duplicate.orderId).toBe(result.orderId);

    // Verify inventory was reserved
    const [p1Reserved] = await db.select().from(products).where(eq(products.id, m1ProductId));
    expect(p1Reserved!.reservedQuantity).toBe(p1Before!.reservedQuantity + 1);

    // Simulate payment success + idempotent duplicate payment event
    const paidOrder = await simulateMockPayment(db, result.orderId, 'paid', { customerId });
    expect(paidOrder.paymentStatus).toBe('paid');
    expect(paidOrder.status).toBe('confirmed');

    const dupPayment = await simulateMockPayment(db, result.orderId, 'paid', { customerId });
    expect(dupPayment.paymentStatus).toBe('paid');

    // Verify stock was committed and reservation cleared
    const [p1After] = await db.select().from(products).where(eq(products.id, m1ProductId));
    expect(p1After!.stockQuantity).toBe(p1Before!.stockQuantity - 1);
    expect(p1After!.reservedQuantity).toBe(p1Before!.reservedQuantity);

    // Verify ownership & cross-customer/cross-merchant isolation
    await expect(
      getCustomerOrderById(db, result.orderId, { guestTokenHash: 'wrong-hash' }),
    ).rejects.toThrowError(/access/);

    const detail = await getCustomerOrderById(db, result.orderId, { customerId });
    expect(detail.merchantOrders.length).toBe(2);
    const m1Sub = detail.merchantOrders.find((m) => m.suborder.merchantId === m1Id)!;
    const m2Sub = detail.merchantOrders.find((m) => m.suborder.merchantId === m2Id)!;

    // Merchant 2 cannot view or transition Merchant 1's suborder
    await expect(getMerchantSuborderById(db, m2Id, m1Sub.suborder.id)).rejects.toThrowError(
      /not found/i,
    );
    await expect(
      transitionMerchantSuborderStatus(db, m2Id, m1Sub.suborder.id, 'processing'),
    ).rejects.toThrowError(/not found/i);

    // Valid transition for Merchant 1
    const processing = await transitionMerchantSuborderStatus(
      db,
      m1Id,
      m1Sub.suborder.id,
      'processing',
    );
    expect(processing.status).toBe('processing');

    // Invalid transition (pending -> completed directly is disallowed)
    await expect(
      transitionMerchantSuborderStatus(db, m2Id, m2Sub.suborder.id, 'completed'),
    ).rejects.toThrowError(/transition/i);

    // Repeated transition is idempotent
    const repeated = await transitionMerchantSuborderStatus(
      db,
      m1Id,
      m1Sub.suborder.id,
      'processing',
    );
    expect(repeated.status).toBe('processing');

    // Verify inventory movements were recorded
    const movements = await db
      .select()
      .from(inventoryMovements)
      .where(eq(inventoryMovements.referenceId, result.orderId));
    expect(movements.length).toBeGreaterThanOrEqual(4);
  });

  it('prevents overselling under concurrent checkout attempts', async () => {
    await db
      .update(products)
      .set({ stockQuantity: 1, reservedQuantity: 0, status: 'active' })
      .where(eq(products.id, limitedStockProductId));

    const g1 = hashGuestCartToken(generateGuestCartToken());
    const g2 = hashGuestCartToken(generateGuestCartToken());

    await addCartItem(db, { guestTokenHash: g1 }, limitedStockProductId, 1);
    await addCartItem(db, { guestTokenHash: g2 }, limitedStockProductId, 1);

    const results = await Promise.allSettled([
      submitCheckout(db, {
        identity: { guestTokenHash: g1 },
        customerName: 'Guest 1',
        customerEmail: 'g1@example.com',
        customerPhone: '9000000001',
        shippingAddress: address,
      }),
      submitCheckout(db, {
        identity: { guestTokenHash: g2 },
        customerName: 'Guest 2',
        customerEmail: 'g2@example.com',
        customerPhone: '9000000002',
        shippingAddress: address,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const [pAfter] = await db
      .select()
      .from(products)
      .where(eq(products.id, limitedStockProductId));
    expect(pAfter!.reservedQuantity).toBe(1);
    expect(pAfter!.stockQuantity).toBe(1);

    // Release via failed payment so stock returns to available
    const winner = fulfilled[0]!;
    if (winner.status === 'fulfilled') {
      await simulateMockPayment(db, winner.value.orderId, 'failed');
    }

    const [pReleased] = await db
      .select()
      .from(products)
      .where(eq(products.id, limitedStockProductId));
    expect(pReleased!.reservedQuantity).toBe(0);
    expect(pReleased!.stockQuantity).toBe(1);
  });

  it('rejects payment on expired reservation and releases inventory', async () => {
    const gHash = hashGuestCartToken(generateGuestCartToken());
    await addCartItem(db, { guestTokenHash: gHash }, limitedStockProductId, 1);

    const checkout = await submitCheckout(db, {
      identity: { guestTokenHash: gHash },
      customerName: 'Expiry Guest',
      customerEmail: 'exp@example.com',
      customerPhone: '9000000003',
      shippingAddress: address,
      reservationMinutes: -1, // Already expired
    });

    await expect(
      simulateMockPayment(db, checkout.orderId, 'paid', { guestTokenHash: gHash }),
    ).rejects.toThrowError(/expired/i);

    const [pAfter] = await db
      .select()
      .from(products)
      .where(eq(products.id, limitedStockProductId));
    expect(pAfter!.reservedQuantity).toBe(0);

    // Verify expireStaleReservations is safe to run repeatedly
    const expiredCount = await expireStaleReservations(db);
    expect(expiredCount).toBeGreaterThanOrEqual(0);
  });
});
