import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { submitCheckout } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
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

    const result = await submitCheckout(getDb(), {
      identity,
      ...parsed.data,
    });

    return NextResponse.json({ order: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
