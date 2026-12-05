import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { submitCheckout } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { dispatchNotification } from '@ecommerce/notifications';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const addressSchema = z.object({
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(4).max(12),
  country: z.string().trim().min(2).max(60).default('IN'),
});

const checkoutSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.string().trim().toLowerCase().email(),
  customerPhone: z.string().trim().min(7).max(20),
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  couponCodes: z.array(z.string().trim().min(1).max(32)).max(5).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid checkout details',
        },
        { status: 400 },
      );
    }

    const identity = await getServerCartIdentity();
    if (!identity.customerId && !identity.guestTokenHash) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Cart is empty' },
        { status: 400 },
      );
    }

    const db = getDb();
    const result = await submitCheckout(db, {
      identity,
      ...parsed.data,
    });

    if (identity.customerId) {
      await dispatchNotification(db, {
        userId: identity.customerId,
        audience: 'customer',
        eventType: 'ORDER_PLACED',
        idempotencyKey: `order_placed:${result.orderId}`,
        title: `Order ${result.orderNumber} placed`,
        body: `Your order ${result.orderNumber} has been placed and is awaiting payment.`,
        recipientEmail: parsed.data.customerEmail,
        metadata: { orderId: result.orderId },
      }).catch(() => undefined);
    }

    return NextResponse.json({ order: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
