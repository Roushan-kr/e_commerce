import {
  type Database,
  eq,
  ledgerEntries,
  ledgerJournals,
  merchantPayables,
  paymentAllocations,
  paymentAttempts,
  sql,
} from '@ecommerce/db';

export interface LedgerReconciliationReport {
  generatedAt: string;
  healthy: boolean;
  unbalancedJournals: Array<{ journalId: string; debitPaise: number; creditPaise: number }>;
  paymentsWithoutLedger: Array<{ paymentAttemptId: string; orderId: string; amountPaise: number }>;
  payableDiscrepancies: Array<{
    merchantOrderId: string;
    allocatedMerchantPaise: number;
    recordedPayablePaise: number;
  }>;
  summary: {
    totalJournalsChecked: number;
    unbalancedCount: number;
    paymentsWithoutLedgerCount: number;
    payableDiscrepancyCount: number;
  };
}

/**
 * Administrative read-only reconciliation report.
 * Never mutates financial records.
 */
export async function runLedgerReconciliationReport(
  db: Database,
): Promise<LedgerReconciliationReport> {
  const journalSums = await db
    .select({
      journalId: ledgerEntries.journalId,
      debitPaise: sql<number>`coalesce(sum(case when ${ledgerEntries.direction} = 'DEBIT' then ${ledgerEntries.amountPaise} else 0 end), 0)::int`,
      creditPaise: sql<number>`coalesce(sum(case when ${ledgerEntries.direction} = 'CREDIT' then ${ledgerEntries.amountPaise} else 0 end), 0)::int`,
    })
    .from(ledgerEntries)
    .groupBy(ledgerEntries.journalId);

  const unbalancedJournals = journalSums.filter((j) => j.debitPaise !== j.creditPaise);

  const capturedPayments = await db
    .select({
      id: paymentAttempts.id,
      orderId: paymentAttempts.orderId,
      amountPaise: paymentAttempts.amountPaise,
    })
    .from(paymentAttempts)
    .where(eq(paymentAttempts.status, 'succeeded'));

  const paymentJournals = await db
    .select({ referenceId: ledgerJournals.referenceId })
    .from(ledgerJournals)
    .where(eq(ledgerJournals.referenceType, 'payment_capture'));

  const journalRefSet = new Set(paymentJournals.map((j) => j.referenceId));
  const paymentsWithoutLedger = capturedPayments
    .filter((p) => !journalRefSet.has(p.id))
    .map((p) => ({
      paymentAttemptId: p.id,
      orderId: p.orderId,
      amountPaise: p.amountPaise,
    }));

  const allocations = await db
    .select({
      merchantOrderId: paymentAllocations.merchantOrderId,
      merchantPayablePaise: paymentAllocations.merchantPayablePaise,
    })
    .from(paymentAllocations);

  const payables = await db
    .select({
      merchantOrderId: merchantPayables.merchantOrderId,
      amountPaise: merchantPayables.amountPaise,
    })
    .from(merchantPayables);

  const payableMap = new Map<string, number>();
  for (const p of payables) {
    payableMap.set(p.merchantOrderId, (payableMap.get(p.merchantOrderId) ?? 0) + p.amountPaise);
  }

  const payableDiscrepancies: LedgerReconciliationReport['payableDiscrepancies'] = [];
  for (const alloc of allocations) {
    const recorded = payableMap.get(alloc.merchantOrderId) ?? 0;
    if (recorded !== alloc.merchantPayablePaise) {
      payableDiscrepancies.push({
        merchantOrderId: alloc.merchantOrderId,
        allocatedMerchantPaise: alloc.merchantPayablePaise,
        recordedPayablePaise: recorded,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    healthy:
      unbalancedJournals.length === 0 &&
      paymentsWithoutLedger.length === 0 &&
      payableDiscrepancies.length === 0,
    unbalancedJournals,
    paymentsWithoutLedger,
    payableDiscrepancies,
    summary: {
      totalJournalsChecked: journalSums.length,
      unbalancedCount: unbalancedJournals.length,
      paymentsWithoutLedgerCount: paymentsWithoutLedger.length,
      payableDiscrepancyCount: payableDiscrepancies.length,
    },
  };
}
