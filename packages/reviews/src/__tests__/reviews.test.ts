import path from 'node:path';
import { addCartItem, clearCart, simulateMockPayment, submitCheckout } from '@ecommerce/commerce';
import { and, createDb, eq, merchants, ne, products, users } from '@ecommerce/db';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ReviewError,
  getProductReviewsAndStats,
  moderateReview,
  replyToReview,
  submitVerifiedReview,
  updateCustomerReview,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Product Reviews, Moderation & Authorization', () => {
  const db = createDb(databaseUrl);

  let customerId: string;
  let adminId: string;
  let m1Id: string;
  let m2Id: string;
  let p1Id: string;
  let paidOrderId: string;

  beforeAll(async () => {
    const [cust] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'customer@example.com'))
      .limit(1);
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'admin@example.com'))
      .limit(1);
    const [m1] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant1')).limit(1);
    const [m2] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant2')).limit(1);
    if (!cust || !admin || !m1 || !m2) throw new Error('Seed data missing.');

    customerId = cust.id;
    adminId = admin.id;
    m1Id = m1.id;
    m2Id = m2.id;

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
    if (!p1) throw new Error('Missing product');
    if (p1.stockQuantity - p1.reservedQuantity < 5) {
      await db
        .update(products)
        .set({ stockQuantity: p1.reservedQuantity + 10 })
        .where(eq(products.id, p1.id));
    }
    p1Id = p1.id;

    await clearCart(db, { customerId });
    await addCartItem(db, { customerId }, p1Id, 1);
    const chk = await submitCheckout(db, {
      identity: { customerId },
      customerName: 'Reviewer',
      customerEmail: 'customer@example.com',
      customerPhone: '9876543210',
      shippingAddress: {
        line1: '1 Review Rd',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        country: 'IN',
      },
    });
    await simulateMockPayment(db, chk.orderId, 'paid', { customerId });
    paidOrderId = chk.orderId;
  });

  afterAll(async () => {
    await clearCart(db, { customerId });
  });

  it('enforces verified purchase, duplicate prevention, cross-tenant reply rejection, and moderation aggregation', async () => {
    // Non-owner cannot review
    await expect(
      submitVerifiedReview(db, {
        customerId: adminId,
        productId: p1Id,
        orderId: paidOrderId,
        rating: 5,
        title: 'Fake',
        body: 'Did not buy this',
      }),
    ).rejects.toThrowError(ReviewError);

    const review = await submitVerifiedReview(db, {
      customerId,
      productId: p1Id,
      orderId: paidOrderId,
      rating: 5,
      title: 'Great keyboard',
      body: 'Solid build quality and fast delivery.',
    });

    // Duplicate review for same order+product rejected
    await expect(
      submitVerifiedReview(db, {
        customerId,
        productId: p1Id,
        orderId: paidOrderId,
        rating: 4,
        title: 'Duplicate',
        body: 'Second attempt',
      }),
    ).rejects.toThrowError(/already reviewed/i);

    // Cross-customer edit rejected
    await expect(
      updateCustomerReview(db, { reviewId: review.id, customerId: adminId, title: 'Hacked' }),
    ).rejects.toThrowError(ReviewError);

    // Merchant 2 cannot reply to Merchant 1's review
    await expect(
      replyToReview(db, { reviewId: review.id, merchantId: m2Id, reply: 'Wrong merchant' }),
    ).rejects.toThrowError(/not found/i);

    // Merchant 1 can reply
    const replied = await replyToReview(db, {
      reviewId: review.id,
      merchantId: m1Id,
      reply: 'Thank you for your feedback!',
    });
    expect(replied.merchantReply).toBe('Thank you for your feedback!');

    // Moderation hides review from public stats
    const beforeHide = await getProductReviewsAndStats(db, p1Id);
    expect(beforeHide.stats.totalPublished).toBeGreaterThanOrEqual(1);

    await moderateReview(db, { reviewId: review.id, adminUserId: adminId, status: 'hidden' });
    const afterHide = await getProductReviewsAndStats(db, p1Id);
    expect(afterHide.stats.totalPublished).toBe(beforeHide.stats.totalPublished - 1);
  });
});
