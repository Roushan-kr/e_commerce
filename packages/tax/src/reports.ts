import {
  type Database,
  and,
  creditNotes,
  eq,
  invoices,
  tcsRecords,
  tdsRecords,
} from '@ecommerce/db';

export const DRAFT_REPORT_DISCLAIMER =
  'DRAFT INTERNAL REPORT FOR CA REVIEW ONLY — NOT A LEGALLY FILED GST RETURN.';

export interface TaxSummaryReport {
  disclaimer: string;
  generatedAt: string;
  merchantId: string | null;
  periodMonth: string | null;
  totals: {
    invoiceCount: number;
    creditNoteCount: number;
    grossTaxablePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    creditNoteTaxReversalPaise: number;
    netGstLiabilityPaise: number;
    tcsPayablePaise: number;
    tdsPayablePaise: number;
    flaggedMissingPanCount: number;
  };
  hsnSummary: Array<{
    hsnSacCode: string;
    quantity: number;
    taxableAmountPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    invoiceType: string;
    merchantId: string;
    placeOfSupplyStateCode: string;
    taxableAmountPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    totalAmountPaise: number;
    issuedAt: string;
  }>;
}

export async function generateTaxSummaryReport(
  db: Database,
  filters?: { merchantId?: string; periodMonth?: string },
): Promise<TaxSummaryReport> {
  const invoiceRows = filters?.merchantId
    ? await db.select().from(invoices).where(eq(invoices.merchantId, filters.merchantId))
    : await db.select().from(invoices);

  const filteredInvoices = filters?.periodMonth
    ? invoiceRows.filter((inv) => inv.issuedAt.toISOString().slice(0, 7) === filters.periodMonth)
    : invoiceRows;

  const creditNoteRows = filters?.merchantId
    ? await db.select().from(creditNotes).where(eq(creditNotes.merchantId, filters.merchantId))
    : await db.select().from(creditNotes);

  const filteredCreditNotes = filters?.periodMonth
    ? creditNoteRows.filter((cn) => cn.issuedAt.toISOString().slice(0, 7) === filters.periodMonth)
    : creditNoteRows;

  const tcsConditions = [];
  if (filters?.merchantId) tcsConditions.push(eq(tcsRecords.merchantId, filters.merchantId));
  if (filters?.periodMonth) tcsConditions.push(eq(tcsRecords.periodMonth, filters.periodMonth));
  const tcsRows =
    tcsConditions.length > 0
      ? await db.select().from(tcsRecords).where(and(...tcsConditions))
      : await db.select().from(tcsRecords);

  const tdsConditions = [];
  if (filters?.merchantId) tdsConditions.push(eq(tdsRecords.merchantId, filters.merchantId));
  if (filters?.periodMonth) tdsConditions.push(eq(tdsRecords.periodMonth, filters.periodMonth));
  const tdsRows =
    tdsConditions.length > 0
      ? await db.select().from(tdsRecords).where(and(...tdsConditions))
      : await db.select().from(tdsRecords);

  let grossTaxablePaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  const hsnMap = new Map<
    string,
    {
      hsnSacCode: string;
      quantity: number;
      taxableAmountPaise: number;
      cgstPaise: number;
      sgstPaise: number;
      igstPaise: number;
    }
  >();

  for (const inv of filteredInvoices) {
    grossTaxablePaise += inv.taxableAmountPaise;
    cgstPaise += inv.cgstPaise;
    sgstPaise += inv.sgstPaise;
    igstPaise += inv.igstPaise;

    for (const line of inv.lineItemsSnapshot ?? []) {
      const code = line.hsnSacCode || '999999';
      const entry = hsnMap.get(code) ?? {
        hsnSacCode: code,
        quantity: 0,
        taxableAmountPaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
      };
      entry.quantity += line.quantity;
      entry.taxableAmountPaise += line.taxableAmountPaise;
      entry.cgstPaise += line.cgstPaise;
      entry.sgstPaise += line.sgstPaise;
      entry.igstPaise += line.igstPaise;
      hsnMap.set(code, entry);
    }
  }

  let creditNoteTaxReversalPaise = 0;
  for (const cn of filteredCreditNotes) {
    creditNoteTaxReversalPaise +=
      cn.cgstReversalPaise + cn.sgstReversalPaise + cn.igstReversalPaise;
  }

  const tcsPayablePaise = tcsRows.reduce((sum, r) => sum + r.tcsAmountPaise, 0);
  const tdsPayablePaise = tdsRows.reduce((sum, r) => sum + r.tdsAmountPaise, 0);
  const flaggedMissingPanCount = tdsRows.filter((r) => r.status === 'flagged_missing_pan').length;

  return {
    disclaimer: DRAFT_REPORT_DISCLAIMER,
    generatedAt: new Date().toISOString(),
    merchantId: filters?.merchantId ?? null,
    periodMonth: filters?.periodMonth ?? null,
    totals: {
      invoiceCount: filteredInvoices.length,
      creditNoteCount: filteredCreditNotes.length,
      grossTaxablePaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      creditNoteTaxReversalPaise,
      netGstLiabilityPaise: cgstPaise + sgstPaise + igstPaise - creditNoteTaxReversalPaise,
      tcsPayablePaise,
      tdsPayablePaise,
      flaggedMissingPanCount,
    },
    hsnSummary: Array.from(hsnMap.values()),
    invoices: filteredInvoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceType: inv.invoiceType,
      merchantId: inv.merchantId,
      placeOfSupplyStateCode: inv.placeOfSupplyStateCode,
      taxableAmountPaise: inv.taxableAmountPaise,
      cgstPaise: inv.cgstPaise,
      sgstPaise: inv.sgstPaise,
      igstPaise: inv.igstPaise,
      totalAmountPaise: inv.totalAmountPaise,
      issuedAt: inv.issuedAt.toISOString(),
    })),
  };
}

export function exportTaxReportCsv(report: TaxSummaryReport): string {
  const rows: string[] = [
    `# ${report.disclaimer}`,
    `# Generated At: ${report.generatedAt}`,
    'Invoice Number,Invoice Type,Merchant ID,Place Of Supply,Taxable Paise,CGST Paise,SGST Paise,IGST Paise,Total Paise,Issued At',
  ];

  for (const inv of report.invoices) {
    rows.push(
      [
        inv.invoiceNumber,
        inv.invoiceType,
        inv.merchantId,
        inv.placeOfSupplyStateCode,
        inv.taxableAmountPaise,
        inv.cgstPaise,
        inv.sgstPaise,
        inv.igstPaise,
        inv.totalAmountPaise,
        inv.issuedAt,
      ].join(','),
    );
  }

  return rows.join('\n');
}
