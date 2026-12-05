import { getDb } from '@ecommerce/db';
import { issuePlatformCommissionInvoice, issueSellerTaxInvoice } from '@ecommerce/tax';
import { NextResponse } from 'next/server';
import { handleApiError, requireApiMerchant } from '@/lib/auth';

export async function POST(
  _request: Request,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const ctx = await requireApiMerchant();
    const { orderId } = await context.params;
    const db = getDb();

    const sellerInvoice = await issueSellerTaxInvoice(db, {
      merchantOrderId: orderId,
      merchantId: ctx.session.merchantMembership!.merchantId,
    });
    const commissionInvoice = await issuePlatformCommissionInvoice(db, {
      merchantOrderId: orderId,
    });

    return NextResponse.json({ sellerInvoice, commissionInvoice }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
