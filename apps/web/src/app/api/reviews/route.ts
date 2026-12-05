import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { getProductReviewsAndStats, submitVerifiedReview } from '@ecommerce/reviews';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const createReviewSchema = z.object({
  productId: z.string().uuid(),
  orderId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(5).max(2000),
});

export async function GET(request: NextRequest) {
  try {
    const productId = new URL(request.url).searchParams.get('productId');
    if (!productId) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'productId query param is required' },
        { status: 400 },
      );
    }

    const result = await getProductReviewsAndStats(getDb(), productId);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireApiCustomer();
    const body = await request.json().catch(() => null);
    const parsed = createReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid review' },
        { status: 400 },
      );
    }

    const review = await submitVerifiedReview(getDb(), {
      customerId: session.user.id,
      ...parsed.data,
    });
    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
