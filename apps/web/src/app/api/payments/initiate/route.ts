import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { initiateOrderPayment } from '@ecommerce/payments';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const initiateSchema = z.object({
  orderId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(4).max(128),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = initiateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Valid orderId and idempotencyKey are required' },
        { status: 400 },
      );
    }

    const identity = await getServerCartIdentity();
    const result = await initiateOrderPayment(getDb(), {
      orderId: parsed.data.orderId,
      idempotencyKey: parsed.data.idempotencyKey,
      identity,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
