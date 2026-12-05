import {
  type Database,
  creditNotes,
  eq,
  invoices,
  merchantTaxProfiles,
  sql,
} from '@ecommerce/db';
import { ensureLedgerAccount, postBalancedJournal } from '@ecommerce/ledger';
import { generateSimplePdfBuffer, saveTaxPdfLocally } from './pdf';
import { TaxError } from './types';

function formatInr(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

export async function issueCreditNote(
  db: Database,
  input: {
    invoiceId: string;
    refundId?: string;
    merchantId?: string;
    reason: string;
    reversalRatioBps?: number;
  },
) {
  const ratioBps = input.reversalRatioBps ?? 10_000;
  if (!Number.isInteger(ratioBps) || ratioBps <= 0 || ratioBps > 10_000) {
    throw new TaxError('INVALID_REVERSAL_RATIO', 'reversalRatioBps must be between 1 and 10000', 400);
  }

  return db.transaction(async (tx) => {
    if (input.refundId) {
      const [existing] = await tx
        .select()
        .from(creditNotes)
        .where(eq(creditNotes.refundId, input.refundId))
        .limit(1);
      if (existing) {
        return existing;
      }
    }

    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(eq(invoices.id, input.invoiceId))
      .limit(1);

    if (!invoice) {
      throw new TaxError('INVOICE_NOT_FOUND', 'Original invoice not found', 404);
    }

    if (input.merchantId && invoice.merchantId !== input.merchantId) {
      throw new TaxError('FORBIDDEN', 'Invoice does not belong to this merchant', 403);
    }

    const [profile] = await tx
      .update(merchantTaxProfiles)
      .set({
        nextInvoiceSeq: sql`${merchantTaxProfiles.nextInvoiceSeq} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(merchantTaxProfiles.merchantId, invoice.merchantId))
      .returning();

    const seqUsed = profile ? profile.nextInvoiceSeq - 1 : Math.floor(Date.now() / 1000);
    const creditNoteNumber = `CN-${invoice.invoiceNumber}-${String(seqUsed).padStart(4, '0')}`;

    const scale = (amount: number) => Math.round((amount * ratioBps) / 10_000);
    const taxableReversalPaise = scale(invoice.taxableAmountPaise);
    const cgstReversalPaise = scale(invoice.cgstPaise);
    const sgstReversalPaise = scale(invoice.sgstPaise);
    const igstReversalPaise = scale(invoice.igstPaise);
    const totalReversalPaise = scale(invoice.totalAmountPaise);

    const reversedLines = (invoice.lineItemsSnapshot ?? []).map((l) => ({
      ...l,
      taxableAmountPaise: scale(l.taxableAmountPaise),
      cgstPaise: scale(l.cgstPaise),
      sgstPaise: scale(l.sgstPaise),
      igstPaise: scale(l.igstPaise),
      totalPaise: scale(l.totalPaise),
    }));

    const pdfBuffer = generateSimplePdfBuffer({
      title: 'GST CREDIT NOTE',
      subtitle: `${invoice.sellerLegalName} - ${creditNoteNumber}`,
      lines: [
        `Credit Note No: ${creditNoteNumber}`,
        `Original Invoice: ${invoice.invoiceNumber}`,
        `Reason: ${input.reason}`,
        `Taxable Reversal: ${formatInr(taxableReversalPaise)}`,
        `CGST Reversal: ${formatInr(cgstReversalPaise)}  SGST Reversal: ${formatInr(sgstReversalPaise)}  IGST Reversal: ${formatInr(igstReversalPaise)}`,
        `Total Reversal: ${formatInr(totalReversalPaise)}`,
      ],
    });

    const pdfStorageRef = await saveTaxPdfLocally(
      `credit-notes/${creditNoteNumber}.pdf`,
      pdfBuffer,
    );

    const [created] = await tx
      .insert(creditNotes)
      .values({
        creditNoteNumber,
        invoiceId: invoice.id,
        refundId: input.refundId ?? null,
        orderId: invoice.orderId,
        merchantOrderId: invoice.merchantOrderId,
        merchantId: invoice.merchantId,
        taxableReversalPaise,
        cgstReversalPaise,
        sgstReversalPaise,
        igstReversalPaise,
        totalReversalPaise,
        lineItemsSnapshot: reversedLines,
        reason: input.reason,
        pdfStorageRef,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create credit note');
    }

    const taxReversalTotal = cgstReversalPaise + sgstReversalPaise + igstReversalPaise;
    if (taxReversalTotal > 0) {
      const gstOutputReversalAccount = await ensureLedgerAccount(tx, {
        code: `SELLER_GST_OUTPUT:${invoice.merchantId}`,
        name: `Seller Output GST (${invoice.merchantId})`,
        accountType: 'LIABILITY',
        merchantId: invoice.merchantId,
      });
      const taxAdjustmentClearing = await ensureLedgerAccount(tx, {
        code: `MERCHANT_TAX_ADJUSTMENT:${invoice.merchantId}`,
        name: `Merchant Tax Adjustment (${invoice.merchantId})`,
        accountType: 'ASSET',
        merchantId: invoice.merchantId,
      });

      await postBalancedJournal(tx, {
        referenceType: 'credit_note_tax_reversal',
        referenceId: created.id,
        idempotencyKey: `credit_note_tax_reversal:${created.id}`,
        description: `GST reversal for credit note ${creditNoteNumber}`,
        lines: [
          {
            accountId: gstOutputReversalAccount.id,
            direction: 'DEBIT',
            amountPaise: taxReversalTotal,
          },
          {
            accountId: taxAdjustmentClearing.id,
            direction: 'CREDIT',
            amountPaise: taxReversalTotal,
          },
        ],
      });
    }

    return created;
  });
}
