import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { replyToReview } from '@ecommerce/reviews';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const replySchema = z.object({
  reply: z.string().trim().min(2).max(2000),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reviewId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { reviewId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const review = await replyToReview(getDb(), {
      reviewId,
      merchantId: membership.merchantId,
      reply: parsed.data.reply,
    });
    return NextResponse.json({ review });
  } catch (err) {
    return handleApiError(err);
  }
}
