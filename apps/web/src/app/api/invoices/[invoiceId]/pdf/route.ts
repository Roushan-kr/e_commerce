import { getDb } from '@ecommerce/db';
import { getAuthorizedInvoicePdf } from '@ecommerce/tax';
import { NextResponse } from 'next/server';
import { handleApiError, requireApiCustomer } from '@/lib/auth';

export async function GET(
  _request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const session = await requireApiCustomer();
    const { invoiceId } = await context.params;
    const db = getDb();

    const platformRole = session.user.platformRole;
    const merchantId = session.merchantMembership?.merchantId;

    const { invoice, pdfBuffer } = await getAuthorizedInvoicePdf(db, {
      invoiceId,
      actorRole:
        platformRole === 'PLATFORM_OWNER'
          ? 'platform_owner'
          : merchantId
            ? 'merchant'
            : 'customer',
      actorCustomerId: session.user.id,
      actorMerchantId: merchantId,
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${invoice.invoiceNumber}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
