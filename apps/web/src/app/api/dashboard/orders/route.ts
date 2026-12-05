import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getMerchantSuborders } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const suborders = await getMerchantSuborders(getDb(), membership.merchantId);
    return NextResponse.json({ orders: suborders });
  } catch (err) {
    return handleApiError(err);
  }
}
