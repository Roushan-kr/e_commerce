import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { getMerchantLedgerSummary } from '@ecommerce/ledger';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const summary = await getMerchantLedgerSummary(getDb(), membership.merchantId);
    return NextResponse.json({ ledger: summary });
  } catch (err) {
    return handleApiError(err);
  }
}
