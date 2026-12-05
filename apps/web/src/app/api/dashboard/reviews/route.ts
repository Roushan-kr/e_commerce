import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantReviews } from '@ecommerce/reviews';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const reviews = await listMerchantReviews(getDb(), membership.merchantId);
    return NextResponse.json({ reviews });
  } catch (err) {
    return handleApiError(err);
  }
}
