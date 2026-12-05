import {
  type Database,
  and,
  eq,
  ledgerEntries,
  ledgerJournals,
  orders,
  paymentAllocations,
  paymentAttempts,
} from '@ecommerce/db';

export interface OrderReconciliationReport {
  orderId: string;
  orderNumber: string;
  orderTotalPaise: number;
  allocatedGrossPaise: number;
  allocatedCommissionPaise: number;
  allocatedMerchantPayablePaise: number;
  ledgerDebitsPaise: number;
  ledgerCreditsPaise: number;
  isReconciled: boolean;
  discrepancies: string[];
}

/**
 * Reconciles an order's payment allocations against its parent order total
 * and verifies that all associated double-entry ledger entries balance.
 */
export async function reconcileOrderPayments(
  db: Database,
  orderId: string,
): Promise<OrderReconciliationReport> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  const allocations = await db
    .select()
    .from(paymentAllocations)
    .where(eq(paymentAllocations.orderId, orderId));

  let allocatedGrossPaise = 0;
  let allocatedCommissionPaise = 0;
  let allocatedMerchantPayablePaise = 0;

  for (const a of allocations) {
    allocatedGrossPaise += a.grossAmountPaise;
    allocatedCommissionPaise += a.commissionPaise;
    allocatedMerchantPayablePaise += a.merchantPayablePaise;
  }

  const attempts = await db
    .select()
    .from(paymentAttempts)
    .where(and(eq(paymentAttempts.orderId, orderId), eq(paymentAttempts.status, 'succeeded')));

  let ledgerDebitsPaise = 0;
  let ledgerCreditsPaise = 0;

  for (const attempt of attempts) {
    const journals = await db
      .select()
      .from(ledgerJournals)
      .where(
        and(
          eq(ledgerJournals.referenceType, 'payment_attempt'),
          eq(ledgerJournals.referenceId, attempt.id),
        ),
      );

    for (const j of journals) {
      const entries = await db
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.journalId, j.id));

      for (const e of entries) {
        if (e.direction === 'DEBIT') ledgerDebitsPaise += e.amountPaise;
        else ledgerCreditsPaise += e.amountPaise;
      }
    }
  }

  const discrepancies: string[] = [];
  if (order.paymentStatus === 'paid') {
    const expectedGrossWithPlatformPromo = order.totalPaise + order.platformDiscountPaise;
    if (allocatedGrossPaise !== expectedGrossWithPlatformPromo) {
      discrepancies.push(
        `Allocated gross (${allocatedGrossPaise}) !== order total + platform promo (${expectedGrossWithPlatformPromo})`,
      );
    }
    if (allocatedCommissionPaise + allocatedMerchantPayablePaise !== allocatedGrossPaise) {
      discrepancies.push('Commission + merchant payable !== allocated gross');
    }
    if (ledgerDebitsPaise !== ledgerCreditsPaise) {
      discrepancies.push(`Ledger unbalanced: debits=${ledgerDebitsPaise}, credits=${ledgerCreditsPaise}`);
    }
    if (ledgerDebitsPaise !== expectedGrossWithPlatformPromo) {
      discrepancies.push(
        `Ledger debits (${ledgerDebitsPaise}) !== expected total (${expectedGrossWithPlatformPromo})`,
      );
    }
  }

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    orderTotalPaise: order.totalPaise,
    allocatedGrossPaise,
    allocatedCommissionPaise,
    allocatedMerchantPayablePaise,
    ledgerDebitsPaise,
    ledgerCreditsPaise,
    isReconciled: discrepancies.length === 0,
    discrepancies,
  };
}
