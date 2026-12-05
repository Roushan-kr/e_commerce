import { getServerCartIdentity, getServerSession, handleApiError } from '@/lib/auth';
import { getCartSummary } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { validateAndAllocateCoupons } from '@ecommerce/promotions';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const validateSchema = z.object({
  codes: z.array(z.string().trim().min(1)).max(5),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = validateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid coupon codes' },
        { status: 400 },
      );
    }

    const [session, identity] = await Promise.all([getServerSession(), getServerCartIdentity()]);
    const db = getDb();
    const cart = await getCartSummary(db, identity);

    const allocation = await validateAndAllocateCoupons(db, {
      codes: parsed.data.codes,
      customerId: session?.user.id ?? null,
      customerEmail: session?.user.email ?? 'guest@example.com',
      merchantGroups: cart.merchantGroups.map((g) => ({
        merchantId: g.merchantId,
        subtotalPaise: g.subtotalPaise,
        items: g.items.map((i) => ({ productId: i.productId, lineTotalPaise: i.lineTotalPaise })),
      })),
    });

    return NextResponse.json({
      totalDiscountPaise: allocation.totalDiscountPaise,
      platformDiscountPaise: allocation.platformDiscountPaise,
      merchantDiscountPaise: allocation.merchantDiscountPaise,
      appliedRedemptions: allocation.appliedRedemptions,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
