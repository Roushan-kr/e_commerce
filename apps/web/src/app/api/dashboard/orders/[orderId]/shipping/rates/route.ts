import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { calculateSuborderRates } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const rateRequestSchema = z.object({
  pickupAddressId: z.string().uuid().optional(),
  lengthCm: z.coerce.number().int().min(1).max(500).default(20),
  breadthCm: z.coerce.number().int().min(1).max(500).default(15),
  heightCm: z.coerce.number().int().min(1).max(500).default(10),
  weightGrams: z.coerce.number().int().min(1).max(50000).default(500),
  isCod: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { orderId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = rateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid package dimensions or weight' },
        { status: 400 },
      );
    }

    const result = await calculateSuborderRates(getDb(), {
      merchantId: membership.merchantId,
      merchantOrderId: orderId,
      ...parsed.data,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
