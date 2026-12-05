import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import {
  deleteCustomerReview,
  reportReview,
  updateCustomerReview,
} from '@ecommerce/reviews';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const updateSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  body: z.string().trim().min(5).max(2000).optional(),
});

const reportSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ reviewId: string }> },
) {
  try {
    const session = await requireApiCustomer();
    const { reviewId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const review = await updateCustomerReview(getDb(), {
      reviewId,
      customerId: session.user.id,
      ...parsed.data,
    });
    return NextResponse.json({ review });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ reviewId: string }> },
) {
  try {
    const session = await requireApiCustomer();
    const { reviewId } = await context.params;
    await deleteCustomerReview(getDb(), reviewId, session.user.id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reviewId: string }> },
) {
  try {
    await requireApiCustomer();
    const { reviewId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }
    const review = await reportReview(getDb(), reviewId, parsed.data.reason);
    return NextResponse.json({ review });
  } catch (err) {
    return handleApiError(err);
  }
}
