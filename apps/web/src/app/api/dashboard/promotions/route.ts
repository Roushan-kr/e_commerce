import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { createCoupon, listCoupons } from '@ecommerce/promotions';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const createMerchantCouponSchema = z.object({
  code: z.string().trim().min(3).max(32),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.coerce.number().int().min(1),
  minCartPaise: z.coerce.number().int().min(0).default(0),
  maxDiscountPaise: z.coerce.number().int().min(1).nullable().optional(),
  startsAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime(),
  maxTotalRedemptions: z.coerce.number().int().min(1).nullable().optional(),
  maxPerCustomerRedemptions: z.coerce.number().int().min(1).default(1),
  firstOrderOnly: z.boolean().optional(),
});

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const list = await listCoupons(getDb(), membership.merchantId);
    return NextResponse.json({ coupons: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { membership } = await requireApiMerchant();
    const body = await request.json().catch(() => null);
    const parsed = createMerchantCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid coupon' },
        { status: 400 },
      );
    }

    const coupon = await createCoupon(getDb(), {
      ...parsed.data,
      fundingOwner: 'merchant',
      merchantId: membership.merchantId,
      startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : new Date(),
      expiresAt: new Date(parsed.data.expiresAt),
    });
    return NextResponse.json({ coupon }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
