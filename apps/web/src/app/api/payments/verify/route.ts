import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { verifyAndSettlePayment } from '@ecommerce/payments';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const verifySchema = z.object({
  paymentAttemptId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Valid paymentAttemptId is required' },
        { status: 400 },
      );
    }

    const identity = await getServerCartIdentity();
    const result = await verifyAndSettlePayment(getDb(), {
      paymentAttemptId: parsed.data.paymentAttemptId,
      identity,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
