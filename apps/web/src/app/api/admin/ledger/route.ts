import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { getPlatformLedgerSummary } from '@ecommerce/ledger';
import { reconcileOrderPayments } from '@ecommerce/payments';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireApiPlatformOwner();
    const db = getDb();
    const orderId = new URL(request.url).searchParams.get('orderId');

    if (orderId) {
      const report = await reconcileOrderPayments(db, orderId);
      return NextResponse.json({ reconciliation: report });
    }

    const summary = await getPlatformLedgerSummary(db);
    return NextResponse.json({ ledger: summary });
  } catch (err) {
    return handleApiError(err);
  }
}
