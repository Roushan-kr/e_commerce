import { and, eq, getDb, invoices } from '@ecommerce/db';
import { issueCreditNote } from '@ecommerce/tax';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireApiMerchant } from '@/lib/auth';

const creditNoteSchema = z.object({
  reason: z.string().min(3).max(500),
  refundId: z.string().uuid().optional(),
  reversalRatioBps: z.number().int().min(1).max(10000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const ctx = await requireApiMerchant();
    const { orderId } = await context.params;
    const body = creditNoteSchema.parse(await request.json());
    const db = getDb();

    const [invoice] = await db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.merchantOrderId, orderId),
          eq(invoices.merchantId, ctx.session.merchantMembership!.merchantId),
          eq(invoices.invoiceType, 'seller_tax_invoice'),
        ),
      )
      .limit(1);

    if (!invoice) {
      return NextResponse.json(
        { error: 'INVOICE_NOT_FOUND', message: 'Seller tax invoice must be issued before creating a credit note' },
        { status: 404 },
      );
    }

    const creditNote = await issueCreditNote(db, {
      invoiceId: invoice.id,
      merchantId: ctx.session.merchantMembership!.merchantId,
      reason: body.reason,
      refundId: body.refundId,
      reversalRatioBps: body.reversalRatioBps,
    });

    return NextResponse.json({ creditNote }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
