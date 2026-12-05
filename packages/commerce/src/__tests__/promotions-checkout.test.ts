import path from 'node:path';
import {
  and,
  createDb,
  eq,
  merchantOrders,
  merchants,
  ne,
  products,
  users,
} from '@ecommerce/db';
import { PromotionError, createCoupon } from '@ecommerce/promotions';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addCartItem,
  clearCart,
  generateGuestCartToken,
  hashGuestCartToken,
  simulateMockPayment,
  submitCheckout,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Promotions, Coupons & Funding Ownership', () => {
  const db = createDb(databaseUrl);

  let customerId: string;
  let m1Id: string;
  let m2Id: string;
  let p1Id: string;
  let p2Id: string;

  const address = {
    line1: '100 Promo St',
    city: 'Bengaluru',
    state: 'KA',
    postalCode: '560001',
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
    if (!cust || !m1 || !m2) throw new Error('Seed data missing.');

    customerId = cust.id;
    m1Id = m1.id;
    m2Id = m2.id;

    const getProd = async (mId: string) => {
      const [p] = await db
        .select()
        .from(products)
        .where(
          and(
            eq(products.merchantId, mId),
            eq(products.status, 'active'),
            ne(products.slug, 'limited-edition-test'),
          ),
        )
        .limit(1);
      if (!p) throw new Error('Missing seeded product');
      if (p.stockQuantity - p.reservedQuantity < 10) {
        await db
          .update(products)
          .set({ stockQuantity: p.reservedQuantity + 20 })
          .where(eq(products.id, p.id));
      }
      return p.id;
    };

    p1Id = await getProd(m1Id);
    p2Id = await getProd(m2Id);
  });

  afterAll(async () => {
    await clearCart(db, { customerId });
  });

  it('allocates platform-funded and merchant-funded coupons accurately and releases on failed checkout', async () => {
    const guestIdentity = { guestTokenHash: hashGuestCartToken(generateGuestCartToken()) };
    const buyerEmail = `promo-${Date.now()}@example.com`;
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    const platCode = `PLAT${suffix}`;
    const m1Code = `M1${suffix}`;
    const expiredCode = `EXP${suffix}`;

    await createCoupon(db, {
      code: platCode,
      fundingOwner: 'platform',
      discountType: 'percentage',
      discountValue: 1000,
      maxDiscountPaise: 50000,
      minCartPaise: 10000,
      startsAt: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 86_400_000),
      maxTotalRedemptions: 5,
      maxPerCustomerRedemptions: 2,
    });

    await createCoupon(db, {
      code: m1Code,
      fundingOwner: 'merchant',
      merchantId: m1Id,
      discountType: 'fixed',
      discountValue: 10000,
      startsAt: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 86_400_000),
      maxTotalRedemptions: 1,
      maxPerCustomerRedemptions: 1,
    });

    await createCoupon(db, {
      code: expiredCode,
      fundingOwner: 'platform',
      discountType: 'fixed',
      discountValue: 5000,
      startsAt: new Date(Date.now() - 86_400_000),
      expiresAt: new Date(Date.now() - 1000),
    });

    await addCartItem(db, guestIdentity, p1Id, 1);
    await addCartItem(db, guestIdentity, p2Id, 1);

    await expect(
      submitCheckout(db, {
        identity: guestIdentity,
        customerName: 'Promo Buyer',
        customerEmail: buyerEmail,
        customerPhone: '9876543210',
        shippingAddress: address,
        couponCodes: [expiredCode],
      }),
    ).rejects.toThrowError(/expired/i);

    const idem = `promo-idem-${Date.now()}`;
    const checkout = await submitCheckout(db, {
      identity: guestIdentity,
      customerName: 'Promo Buyer',
      customerEmail: buyerEmail,
      customerPhone: '9876543210',
      shippingAddress: address,
      idempotencyKey: idem,
      couponCodes: [platCode, m1Code],
    });

    expect(checkout.platformDiscountPaise).toBeGreaterThan(0);
    expect(checkout.merchantDiscountPaise).toBe(10000);
    expect(checkout.totalPaise).toBe(checkout.subtotalPaise - checkout.discountPaise);

    const dup = await submitCheckout(db, {
      identity: guestIdentity,
      customerName: 'Promo Buyer',
      customerEmail: buyerEmail,
      customerPhone: '9876543210',
      shippingAddress: address,
      idempotencyKey: idem,
      couponCodes: [platCode, m1Code],
    });
    expect(dup.orderId).toBe(checkout.orderId);

    const subs = await db
      .select()
      .from(merchantOrders)
      .where(eq(merchantOrders.orderId, checkout.orderId));
    const sub1 = subs.find((s) => s.merchantId === m1Id)!;
    const sub2 = subs.find((s) => s.merchantId === m2Id)!;
    expect(sub1.merchantDiscountPaise).toBe(10000);
    expect(sub2.merchantDiscountPaise).toBe(0);

    await simulateMockPayment(db, checkout.orderId, 'failed', guestIdentity);

    await addCartItem(db, guestIdentity, p1Id, 1);
    const retryCheckout = await submitCheckout(db, {
      identity: guestIdentity,
      customerName: 'Promo Buyer',
      customerEmail: buyerEmail,
      customerPhone: '9876543210',
      shippingAddress: address,
      couponCodes: [m1Code],
    });
    expect(retryCheckout.merchantDiscountPaise).toBe(10000);
  });

  it('rejects merchant coupon without merchantId', async () => {
    await expect(
      createCoupon(db, {
        code: `BAD${Date.now().toString().slice(-4)}`,
        fundingOwner: 'merchant',
        discountType: 'fixed',
        discountValue: 1000,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 100_000),
      }),
    ).rejects.toThrowError(PromotionError);
  });
});
