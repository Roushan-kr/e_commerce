import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantShipments } from '@ecommerce/shipping';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const rows = await listMerchantShipments(getDb(), membership.merchantId);
    return NextResponse.json({ shipments: rows });
  } catch (err) {
    return handleApiError(err);
  }
}
