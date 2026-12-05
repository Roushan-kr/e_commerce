import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import {
  createMerchantPickupAddress,
  listMerchantPickupAddresses,
} from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const createAddressSchema = z.object({
  contactName: z.string().trim().min(2).max(120),
  contactPhone: z.string().trim().min(7).max(20),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit Indian PIN code required'),
  isDefault: z.boolean().optional(),
});

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const addresses = await listMerchantPickupAddresses(getDb(), membership.merchantId);
    return NextResponse.json({ addresses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { membership } = await requireApiMerchant();
    const body = await request.json().catch(() => null);
    const parsed = createAddressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid address' },
        { status: 400 },
      );
    }

    const address = await createMerchantPickupAddress(
      getDb(),
      membership.merchantId,
      parsed.data,
    );
    return NextResponse.json({ address }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
