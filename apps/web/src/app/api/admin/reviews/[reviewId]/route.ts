import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { moderateReview } from '@ecommerce/reviews';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const moderateSchema = z.object({
  status: z.enum(['pending', 'published', 'rejected', 'hidden']),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ reviewId: string }> },
) {
  try {
    const session = await requireApiPlatformOwner();
    const { reviewId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = moderateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const review = await moderateReview(getDb(), {
      reviewId,
      adminUserId: session.user.id,
      status: parsed.data.status,
    });
    return NextResponse.json({ review });
  } catch (err) {
    return handleApiError(err);
  }
}
