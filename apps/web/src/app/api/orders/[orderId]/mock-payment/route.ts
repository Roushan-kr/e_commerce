import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { simulateMockPayment } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const mockPaymentSchema = z.object({
  outcome: z.enum(['paid', 'failed']),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { orderId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = mockPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Outcome must be "paid" or "failed"' },
        { status: 400 },
      );
    }

    const identity = await getServerCartIdentity();
    const order = await simulateMockPayment(
      getDb(),
      orderId,
      parsed.data.outcome,
      identity,
    );

    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
