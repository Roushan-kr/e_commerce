import {
  type Database,
  and,
  eq,
  invoices,
  merchantOrders,
  merchantTaxProfiles,
  orderItems,
  orders,
  platformTaxProfiles,
  sql,
} from '@ecommerce/db';
import { calculateLineGst } from './calculator';
import { generateSimplePdfBuffer, readTaxPdfLocally, saveTaxPdfLocally } from './pdf';
import { resolvePlaceOfSupply } from './place-of-supply';
import { TaxError } from './types';

function formatFinancialYear(date: Date): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

function formatInr(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

function buildSellerInvoicePdf(params: {
  invoiceNumber: string;
  issuedAt: Date;
  sellerName: string;
  sellerGstin: string | null;
  sellerStateCode: string;
  buyerName: string;
  buyerStateCode: string;
  placeOfSupplyStateCode: string;
  orderNumber: string;
  lines: Array<{
    description: string;
    hsnSacCode: string;
    quantity: number;
    taxableAmountPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    totalPaise: number;
  }>;
  taxableAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  shippingPaise: number;
  shippingTaxPaise: number;
  totalAmountPaise: number;
}): Buffer {
  const pdfLines: string[] = [
    `Invoice No: ${params.invoiceNumber}   Date: ${params.issuedAt.toISOString().slice(0, 10)}`,
    `Order Ref: ${params.orderNumber}`,
    `Seller: ${params.sellerName} (GSTIN: ${params.sellerGstin ?? 'UNREGISTERED'}, State: ${params.sellerStateCode})`,
    `Buyer: ${params.buyerName} (State: ${params.buyerStateCode}, PoS: ${params.placeOfSupplyStateCode})`,
    '------------------------------------------------------------------------',
    'Item | HSN/SAC | Qty | Taxable | CGST | SGST | IGST | Total',
  ];

  for (const line of params.lines) {
    pdfLines.push(
      `${line.description.slice(0, 22)} | ${line.hsnSacCode} | ${line.quantity} | ${formatInr(line.taxableAmountPaise)} | ${formatInr(line.cgstPaise)} | ${formatInr(line.sgstPaise)} | ${formatInr(line.igstPaise)} | ${formatInr(line.totalPaise)}`,
    );
  }

  pdfLines.push('------------------------------------------------------------------------');
  pdfLines.push(`Taxable Value: ${formatInr(params.taxableAmountPaise)}`);
  pdfLines.push(
    `CGST: ${formatInr(params.cgstPaise)}  SGST: ${formatInr(params.sgstPaise)}  IGST: ${formatInr(params.igstPaise)}`,
  );
  if (params.shippingPaise > 0) {
    pdfLines.push(
      `Shipping: ${formatInr(params.shippingPaise)}  Shipping GST: ${formatInr(params.shippingTaxPaise)}`,
    );
  }
  pdfLines.push(`Grand Total: ${formatInr(params.totalAmountPaise)}`);
  pdfLines.push('Note: System-generated GST Tax Invoice.');

  return generateSimplePdfBuffer({
    title: 'TAX INVOICE (ORIGINAL FOR RECIPIENT)',
    subtitle: `${params.sellerName} - ${params.invoiceNumber}`,
    lines: pdfLines,
  });
}

export async function issueSellerTaxInvoice(
  db: Database,
  input: { merchantOrderId: string; merchantId?: string },
) {
  const existingPrecheck = await db
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.invoiceType, 'seller_tax_invoice'),
        eq(invoices.merchantOrderId, input.merchantOrderId),
      ),
    )
    .limit(1);

  if (existingPrecheck[0]) {
    if (input.merchantId && existingPrecheck[0].merchantId !== input.merchantId) {
      throw new TaxError('FORBIDDEN', 'Invoice does not belong to this merchant', 403);
    }
    return existingPrecheck[0];
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.invoiceType, 'seller_tax_invoice'),
          eq(invoices.merchantOrderId, input.merchantOrderId),
        ),
      )
      .limit(1);

    if (existing) {
      if (input.merchantId && existing.merchantId !== input.merchantId) {
        throw new TaxError('FORBIDDEN', 'Invoice does not belong to this merchant', 403);
      }
      return existing;
    }

    const [suborder] = await tx
      .select()
      .from(merchantOrders)
      .where(eq(merchantOrders.id, input.merchantOrderId))
      .limit(1);

    if (!suborder) {
      throw new TaxError('SUBORDER_NOT_FOUND', 'Merchant suborder not found', 404);
    }
    if (input.merchantId && suborder.merchantId !== input.merchantId) {
      throw new TaxError('FORBIDDEN', 'Merchant suborder does not belong to this merchant', 403);
    }

    const [parentOrder] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, suborder.orderId))
      .limit(1);

    if (!parentOrder) {
      throw new TaxError('ORDER_NOT_FOUND', 'Parent order not found', 404);
    }

    const [taxProfile] = await tx
      .update(merchantTaxProfiles)
      .set({
        nextInvoiceSeq: sql`${merchantTaxProfiles.nextInvoiceSeq} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(merchantTaxProfiles.merchantId, suborder.merchantId))
      .returning();

    if (!taxProfile) {
      throw new TaxError(
        'MERCHANT_TAX_PROFILE_MISSING',
        'Merchant tax profile must be configured before issuing an invoice',
        400,
      );
    }

    const seqUsed = taxProfile.nextInvoiceSeq - 1;
    const now = new Date();
    const invoiceNumber = `${taxProfile.invoicePrefix}${formatFinancialYear(now)}-${String(seqUsed).padStart(6, '0')}`;

    const items = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.merchantOrderId, suborder.id));

    const lineSnapshots = items.map((item) => ({
      description: item.productName,
      hsnSacCode: item.hsnSacCode ?? '999999',
      quantity: item.quantity,
      unitPricePaise: item.unitPricePaise,
      discountPaise: 0,
      taxableAmountPaise: item.taxableAmountPaise || item.lineTotalPaise,
      gstRateBps: item.gstRateBps,
      cgstPaise: item.cgstPaise,
      sgstPaise: item.sgstPaise,
      igstPaise: item.igstPaise,
      totalPaise: item.lineTotalPaise + (item.taxPricingMode === 'exclusive' ? item.taxPaise : 0),
    }));

    const buyerName = parentOrder.customerName || 'Customer';
    const buyerStateCode =
      suborder.placeOfSupplyStateCode ?? parentOrder.placeOfSupplyStateCode ?? '29';
    const sellerStateCode = suborder.sellerStateCode ?? taxProfile.stateCode;
    const placeOfSupplyStateCode = suborder.placeOfSupplyStateCode ?? buyerStateCode;

    const shippingTaxPaise = Math.max(
      0,
      suborder.taxPaise - items.reduce((sum, i) => sum + i.taxPaise, 0),
    );
    const totalAmountPaise =
      lineSnapshots.reduce((sum, l) => sum + l.totalPaise, 0) +
      suborder.shippingPaise +
      shippingTaxPaise;

    const pdfBuffer = buildSellerInvoicePdf({
      invoiceNumber,
      issuedAt: now,
      sellerName: taxProfile.legalBusinessName,
      sellerGstin: taxProfile.gstin,
      sellerStateCode,
      buyerName,
      buyerStateCode,
      placeOfSupplyStateCode,
      orderNumber: parentOrder.orderNumber,
      lines: lineSnapshots,
      taxableAmountPaise: suborder.taxableAmountPaise || suborder.subtotalPaise,
      cgstPaise: suborder.cgstPaise,
      sgstPaise: suborder.sgstPaise,
      igstPaise: suborder.igstPaise,
      shippingPaise: suborder.shippingPaise,
      shippingTaxPaise,
      totalAmountPaise,
    });

    const pdfStorageRef = await saveTaxPdfLocally(`invoices/${invoiceNumber}.pdf`, pdfBuffer);

    const [created] = await tx
      .insert(invoices)
      .values({
        invoiceNumber,
        invoiceType: 'seller_tax_invoice',
        orderId: parentOrder.id,
        merchantOrderId: suborder.id,
        merchantId: suborder.merchantId,
        sellerLegalName: taxProfile.legalBusinessName,
        sellerGstin: taxProfile.gstin,
        sellerStateCode,
        buyerName,
        buyerStateCode,
        placeOfSupplyStateCode,
        taxableAmountPaise: suborder.taxableAmountPaise || suborder.subtotalPaise,
        cgstPaise: suborder.cgstPaise,
        sgstPaise: suborder.sgstPaise,
        igstPaise: suborder.igstPaise,
        shippingPaise: suborder.shippingPaise,
        shippingTaxPaise,
        totalAmountPaise,
        lineItemsSnapshot: lineSnapshots,
        pdfStorageRef,
        status: 'issued',
        issuedAt: now,
      })
      .returning();

    return created;
  });
}

export async function issuePlatformCommissionInvoice(
  db: Database,
  input: { merchantOrderId: string },
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.invoiceType, 'platform_commission_invoice'),
          eq(invoices.merchantOrderId, input.merchantOrderId),
        ),
      )
      .limit(1);

    if (existing) {
      return existing;
    }

    const [suborder] = await tx
      .select()
      .from(merchantOrders)
      .where(eq(merchantOrders.id, input.merchantOrderId))
      .limit(1);

    if (!suborder) {
      throw new TaxError('SUBORDER_NOT_FOUND', 'Merchant suborder not found', 404);
    }

    const [merchantProfile] = await tx
      .select()
      .from(merchantTaxProfiles)
      .where(eq(merchantTaxProfiles.merchantId, suborder.merchantId))
      .limit(1);

    const [platformProfile] = await tx
      .update(platformTaxProfiles)
      .set({
        nextInvoiceSeq: sql`${platformTaxProfiles.nextInvoiceSeq} + 1`,
        updatedAt: new Date(),
      })
      .returning();

    if (!platformProfile) {
      throw new TaxError(
        'PLATFORM_TAX_PROFILE_MISSING',
        'Platform tax profile must be configured before issuing commission invoice',
        400,
      );
    }

    const buyerStateCode = merchantProfile?.stateCode ?? platformProfile.stateCode;
    const pos = resolvePlaceOfSupply({
      sellerStateCode: platformProfile.stateCode,
      shippingStateOrCode: buyerStateCode,
    });

    const line = calculateLineGst(
      {
        itemKey: 'commission',
        description: `Marketplace Commission (${suborder.merchantOrderNumber})`,
        quantity: 1,
        unitPricePaise: suborder.commissionPaise,
        discountPaise: 0,
        hsnSacCode: platformProfile.commissionSacCode,
        taxClassificationCode: 'PLATFORM_COMMISSION',
        gstRateBps: platformProfile.commissionGstRateBps,
        pricingMode: 'exclusive',
      },
      pos.supplyType,
      true,
    );

    const seqUsed = platformProfile.nextInvoiceSeq - 1;
    const now = new Date();
    const invoiceNumber = `${platformProfile.invoicePrefix}${formatFinancialYear(now)}-${String(seqUsed).padStart(6, '0')}`;

    const lineSnapshots = [
      {
        description: line.description,
        hsnSacCode: line.hsnSacCode,
        quantity: 1,
        unitPricePaise: suborder.commissionPaise,
        discountPaise: 0,
        taxableAmountPaise: line.taxableAmountPaise,
        gstRateBps: line.gstRateBps,
        cgstPaise: line.cgstPaise,
        sgstPaise: line.sgstPaise,
        igstPaise: line.igstPaise,
        totalPaise: line.totalAmountPaise,
      },
    ];

    const buyerName = merchantProfile?.legalBusinessName ?? `Merchant ${suborder.merchantId}`;
    const pdfBuffer = buildSellerInvoicePdf({
      invoiceNumber,
      issuedAt: now,
      sellerName: platformProfile.legalName,
      sellerGstin: platformProfile.gstin,
      sellerStateCode: platformProfile.stateCode,
      buyerName,
      buyerStateCode,
      placeOfSupplyStateCode: pos.placeOfSupplyStateCode,
      orderNumber: suborder.merchantOrderNumber,
      lines: lineSnapshots,
      taxableAmountPaise: line.taxableAmountPaise,
      cgstPaise: line.cgstPaise,
      sgstPaise: line.sgstPaise,
      igstPaise: line.igstPaise,
      shippingPaise: 0,
      shippingTaxPaise: 0,
      totalAmountPaise: line.totalAmountPaise,
    });

    const pdfStorageRef = await saveTaxPdfLocally(`invoices/${invoiceNumber}.pdf`, pdfBuffer);

    const [created] = await tx
      .insert(invoices)
      .values({
        invoiceNumber,
        invoiceType: 'platform_commission_invoice',
        orderId: suborder.orderId,
        merchantOrderId: suborder.id,
        merchantId: suborder.merchantId,
        sellerLegalName: platformProfile.legalName,
        sellerGstin: platformProfile.gstin,
        sellerStateCode: platformProfile.stateCode,
        buyerName,
        buyerStateCode,
        placeOfSupplyStateCode: pos.placeOfSupplyStateCode,
        taxableAmountPaise: line.taxableAmountPaise,
        cgstPaise: line.cgstPaise,
        sgstPaise: line.sgstPaise,
        igstPaise: line.igstPaise,
        shippingPaise: 0,
        shippingTaxPaise: 0,
        totalAmountPaise: line.totalAmountPaise,
        lineItemsSnapshot: lineSnapshots,
        pdfStorageRef,
        status: 'issued',
        issuedAt: now,
      })
      .returning();

    return created;
  });
}

export async function getAuthorizedInvoicePdf(
  db: Database,
  params: {
    invoiceId: string;
    actorRole: 'platform_owner' | 'merchant' | 'customer';
    actorMerchantId?: string | null;
    actorCustomerId?: string | null;
  },
) {
  const [invoice] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, params.invoiceId))
    .limit(1);

  if (!invoice) {
    throw new TaxError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
  }

  if (params.actorRole === 'merchant') {
    if (!params.actorMerchantId || invoice.merchantId !== params.actorMerchantId) {
      throw new TaxError('FORBIDDEN', 'You do not have access to this invoice', 403);
    }
  } else if (params.actorRole === 'customer') {
    if (invoice.invoiceType !== 'seller_tax_invoice') {
      throw new TaxError('FORBIDDEN', 'Customers can only access seller tax invoices', 403);
    }
    const [order] = await db
      .select({ customerId: orders.customerId })
      .from(orders)
      .where(eq(orders.id, invoice.orderId))
      .limit(1);

    if (!order || !params.actorCustomerId || order.customerId !== params.actorCustomerId) {
      throw new TaxError('FORBIDDEN', 'You do not have access to this invoice', 403);
    }
  }

  let pdfBuffer: Buffer;
  if (invoice.pdfStorageRef) {
    try {
      pdfBuffer = await readTaxPdfLocally(invoice.pdfStorageRef);
    } catch {
      pdfBuffer = generateSimplePdfBuffer({
        title: `INVOICE ${invoice.invoiceNumber}`,
        subtitle: invoice.sellerLegalName,
        lines: [
          `Invoice No: ${invoice.invoiceNumber}`,
          `Total: ${formatInr(invoice.totalAmountPaise)}`,
        ],
      });
    }
  } else {
    pdfBuffer = generateSimplePdfBuffer({
      title: `INVOICE ${invoice.invoiceNumber}`,
      subtitle: invoice.sellerLegalName,
      lines: [
        `Invoice No: ${invoice.invoiceNumber}`,
        `Total: ${formatInr(invoice.totalAmountPaise)}`,
      ],
    });
  }

  return {
    invoice,
    pdfBuffer,
  };
}
