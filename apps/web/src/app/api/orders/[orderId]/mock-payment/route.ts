import { randomUUID } from 'node:crypto';
import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { dispatchNotification } from '@ecommerce/notifications';
import { initiateOrderPayment, verifyAndSettlePayment } from '@ecommerce/payments';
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
    const db = getDb();
    const { attempt } = await initiateOrderPayment(db, {
      orderId,
      idempotencyKey: `mock_${orderId}_${randomUUID()}`,
      identity,
    });

    const settled = await verifyAndSettlePayment(db, {
      paymentAttemptId: attempt.id,
      identity,
      simulateOutcome: parsed.data.outcome === 'paid' ? 'succeeded' : 'failed',
    });

    if (settled.order.customerId) {
      await dispatchNotification(db, {
        userId: settled.order.customerId,
        audience: 'customer',
        eventType: settled.order.paymentStatus === 'paid' ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
        idempotencyKey: `payment_${settled.order.paymentStatus}:${settled.order.id}`,
        title:
          settled.order.paymentStatus === 'paid'
            ? `Payment confirmed for ${settled.order.orderNumber}`
            : `Payment failed for ${settled.order.orderNumber}`,
        body:
          settled.order.paymentStatus === 'paid'
            ? `Your payment for order ${settled.order.orderNumber} succeeded.`
            : `Your payment for order ${settled.order.orderNumber} failed.`,
        recipientEmail: settled.order.customerEmail,
        metadata: { orderId: settled.order.id },
      }).catch(() => undefined);
    }

    return NextResponse.json({ order: settled.order, attempt: settled.attempt });
  } catch (err) {
    return handleApiError(err);
  }
}
