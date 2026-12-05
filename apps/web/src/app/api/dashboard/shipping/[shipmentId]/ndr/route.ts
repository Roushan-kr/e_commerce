import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { resolveNdrRecord } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const ndrSchema = z.object({
  ndrId: z.string().uuid(),
  resolution: z.enum([
    'reattempt_delivery',
    'update_address',
    'update_phone',
    'customer_contacted',
    'return_to_origin',
  ]),
  resolutionNotes: z.string().max(500).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ shipmentId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { shipmentId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = ndrSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid NDR resolution payload' },
        { status: 400 },
      );
    }

    const ndr = await resolveNdrRecord(getDb(), {
      merchantId: membership.merchantId,
      shipmentId,
      ...parsed.data,
    });
    return NextResponse.json({ ndr });
  } catch (err) {
    return handleApiError(err);
  }
}
