import {
  type Database,
  type ProductReview,
  and,
  desc,
  eq,
  merchantOrders,
  orderItems,
  orders,
  productReviews,
  users,
} from '@ecommerce/db';

export class ReviewError extends Error {
  constructor(
    public readonly code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT',
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ReviewError';
  }
}

export interface ReviewAggregation {
  averageRating: number;
  totalPublished: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

/**
 * Submits a verified-purchase review.
 * Requires customerId to own a paid parent order containing the productId.
 */
export async function submitVerifiedReview(
  db: Database,
  input: {
    customerId: string;
    productId: string;
    orderId: string;
    rating: number;
    title: string;
    body: string;
  },
): Promise<ProductReview> {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw new ReviewError('VALIDATION_ERROR', 400, 'Rating must be an integer between 1 and 5');
  }

  // Verify customer owns a paid order containing this product
  const purchased = await db
    .select({
      merchantId: merchantOrders.merchantId,
      paymentStatus: orders.paymentStatus,
      customerId: orders.customerId,
    })
    .from(orderItems)
    .innerJoin(merchantOrders, eq(orderItems.merchantOrderId, merchantOrders.id))
    .innerJoin(orders, eq(merchantOrders.orderId, orders.id))
    .where(and(eq(orders.id, input.orderId), eq(orderItems.productId, input.productId)))
    .limit(1);

  const match = purchased[0];
  if (!match || match.customerId !== input.customerId) {
    throw new ReviewError(
      'FORBIDDEN',
      403,
      'You can only review products from your own verified purchases',
    );
  }
  if (match.paymentStatus !== 'paid') {
    throw new ReviewError('FORBIDDEN', 403, 'Order must be paid before submitting a review');
  }

  const [existing] = await db
    .select({ id: productReviews.id })
    .from(productReviews)
    .where(
      and(
        eq(productReviews.customerId, input.customerId),
        eq(productReviews.productId, input.productId),
        eq(productReviews.orderId, input.orderId),
      ),
    )
    .limit(1);

  if (existing) {
    throw new ReviewError(
      'CONFLICT',
      409,
      'You have already reviewed this product for this order',
    );
  }

  const [created] = await db
    .insert(productReviews)
    .values({
      productId: input.productId,
      merchantId: match.merchantId,
      customerId: input.customerId,
      orderId: input.orderId,
      rating: input.rating,
      title: input.title.trim(),
      body: input.body.trim(),
      status: 'published',
    })
    .returning();

  if (!created) throw new Error('Failed to create review');
  return created;
}

export async function updateCustomerReview(
  db: Database,
  input: {
    reviewId: string;
    customerId: string;
    rating?: number;
    title?: string;
    body?: string;
  },
): Promise<ProductReview> {
  const [review] = await db
    .select()
    .from(productReviews)
    .where(eq(productReviews.id, input.reviewId))
    .limit(1);

  if (!review) throw new ReviewError('NOT_FOUND', 404, 'Review not found');
  if (review.customerId !== input.customerId) {
    throw new ReviewError('FORBIDDEN', 403, 'You can only edit your own reviews');
  }
  if (input.rating !== undefined && (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)) {
    throw new ReviewError('VALIDATION_ERROR', 400, 'Rating must be between 1 and 5');
  }

  const [updated] = await db
    .update(productReviews)
    .set({
      ...(input.rating !== undefined ? { rating: input.rating } : {}),
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.body !== undefined ? { body: input.body.trim() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(productReviews.id, review.id))
    .returning();

  return updated ?? review;
}

export async function deleteCustomerReview(
  db: Database,
  reviewId: string,
  customerId: string,
): Promise<void> {
  const [review] = await db
    .select()
    .from(productReviews)
    .where(eq(productReviews.id, reviewId))
    .limit(1);

  if (!review) throw new ReviewError('NOT_FOUND', 404, 'Review not found');
  if (review.customerId !== customerId) {
    throw new ReviewError('FORBIDDEN', 403, 'You can only delete your own reviews');
  }

  await db.delete(productReviews).where(eq(productReviews.id, review.id));
}

export async function replyToReview(
  db: Database,
  input: {
    reviewId: string;
    merchantId: string;
    reply: string;
  },
): Promise<ProductReview> {
  const [review] = await db
    .select()
    .from(productReviews)
    .where(and(eq(productReviews.id, input.reviewId), eq(productReviews.merchantId, input.merchantId)))
    .limit(1);

  if (!review) {
    throw new ReviewError('NOT_FOUND', 404, 'Review not found for this merchant');
  }

  const [updated] = await db
    .update(productReviews)
    .set({
      merchantReply: input.reply.trim(),
      merchantRepliedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(productReviews.id, review.id))
    .returning();

  return updated ?? review;
}

export async function moderateReview(
  db: Database,
  input: {
    reviewId: string;
    adminUserId: string;
    status: 'pending' | 'published' | 'rejected' | 'hidden';
  },
): Promise<ProductReview> {
  const [updated] = await db
    .update(productReviews)
    .set({
      status: input.status,
      moderatedByUserId: input.adminUserId,
      updatedAt: new Date(),
    })
    .where(eq(productReviews.id, input.reviewId))
    .returning();

  if (!updated) throw new ReviewError('NOT_FOUND', 404, 'Review not found');
  return updated;
}

export async function reportReview(
  db: Database,
  reviewId: string,
  reason: string,
): Promise<ProductReview> {
  const [updated] = await db
    .update(productReviews)
    .set({
      isReported: true,
      reportReason: reason.trim(),
      updatedAt: new Date(),
    })
    .where(eq(productReviews.id, reviewId))
    .returning();

  if (!updated) throw new ReviewError('NOT_FOUND', 404, 'Review not found');
  return updated;
}

/**
 * Returns only PUBLISHED reviews and aggregation metrics for a product.
 * Hidden, rejected, or pending reviews do not affect public ratings.
 */
export async function getProductReviewsAndStats(db: Database, productId: string) {
  const rows = await db
    .select({
      review: productReviews,
      authorName: users.name,
    })
    .from(productReviews)
    .innerJoin(users, eq(productReviews.customerId, users.id))
    .where(and(eq(productReviews.productId, productId), eq(productReviews.status, 'published')))
    .orderBy(desc(productReviews.createdAt));

  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;

  for (const r of rows) {
    const rating = r.review.rating as 1 | 2 | 3 | 4 | 5;
    distribution[rating] += 1;
    sum += rating;
  }

  const totalPublished = rows.length;
  const averageRating = totalPublished > 0 ? Number((sum / totalPublished).toFixed(2)) : 0;

  return {
    stats: {
      averageRating,
      totalPublished,
      distribution,
    } satisfies ReviewAggregation,
    reviews: rows.map((r) => ({
      ...r.review,
      authorName: r.authorName,
    })),
  };
}

export async function listMerchantReviews(db: Database, merchantId: string) {
  return db
    .select()
    .from(productReviews)
    .where(eq(productReviews.merchantId, merchantId))
    .orderBy(desc(productReviews.createdAt));
}

export async function listAllReviewsForAdmin(db: Database) {
  return db.select().from(productReviews).orderBy(desc(productReviews.createdAt));
}
