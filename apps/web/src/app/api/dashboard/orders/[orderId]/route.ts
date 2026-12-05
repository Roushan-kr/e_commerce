import { handleApiError, requireApiMerchant } from '@/lib/auth';
import {
  getMerchantSuborderById,
  transitionMerchantSuborderStatus,
} from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const transitionSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'processing', 'cancelled', 'completed']),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { orderId } = await context.params;
    const detail = await getMerchantSuborderById(getDb(), membership.merchantId, orderId);
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { orderId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = transitionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid order status' },
        { status: 400 },
      );
    }

    const updated = await transitionMerchantSuborderStatus(
      getDb(),
      membership.merchantId,
      orderId,
      parsed.data.status,
    );

    return NextResponse.json({ suborder: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
