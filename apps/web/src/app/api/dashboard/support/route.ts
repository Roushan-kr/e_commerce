import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantTickets } from '@ecommerce/support';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const tickets = await listMerchantTickets(getDb(), membership.merchantId);
    return NextResponse.json({ tickets });
  } catch (err) {
    return handleApiError(err);
  }
}
