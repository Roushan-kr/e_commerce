import {
  type Database,
  type LedgerAccount,
  type LedgerJournal,
  desc,
  eq,
  ledgerAccounts,
  ledgerEntries,
  ledgerJournals,
  merchantPayables,
  platformCommissions,
} from '@ecommerce/db';

export type LedgerErrorCode = 'UNBALANCED_JOURNAL' | 'INVALID_AMOUNT';

export class LedgerError extends Error {
  constructor(
    public readonly code: LedgerErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'LedgerError';
  }
}

type DbOrTx = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

export interface JournalLineInput {
  accountId: string;
  direction: 'DEBIT' | 'CREDIT';
  amountPaise: number;
}

export async function ensureLedgerAccount(
  tx: DbOrTx,
  input: {
    code: string;
    name: string;
    accountType: 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';
    merchantId?: string | null;
    currency?: string;
  },
): Promise<LedgerAccount> {
  await tx
    .insert(ledgerAccounts)
    .values({
      code: input.code,
      name: input.name,
      accountType: input.accountType,
      merchantId: input.merchantId ?? null,
      currency: input.currency ?? 'INR',
    })
    .onConflictDoNothing({ target: ledgerAccounts.code });

  const [account] = await tx
    .select()
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.code, input.code))
    .limit(1);

  if (!account) {
    throw new Error(`Failed to resolve ledger account ${input.code}`);
  }
  return account;
}

/**
 * Posts an immutable double-entry journal transaction.
 * Enforces sum(DEBIT) === sum(CREDIT) in integer paise and idempotency via idempotencyKey.
 */
export async function postBalancedJournal(
  tx: DbOrTx,
  input: {
    referenceType: string;
    referenceId: string;
    idempotencyKey: string;
    description: string;
    currency?: string;
    lines: JournalLineInput[];
  },
): Promise<LedgerJournal> {
  const [existing] = await tx
    .select()
    .from(ledgerJournals)
    .where(eq(ledgerJournals.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existing) {
    return existing;
  }

  let totalDebits = 0;
  let totalCredits = 0;

  for (const line of input.lines) {
    if (!Number.isSafeInteger(line.amountPaise) || line.amountPaise <= 0) {
      throw new LedgerError('INVALID_AMOUNT', 'Ledger entry amountPaise must be a positive integer');
    }
    if (line.direction === 'DEBIT') {
      totalDebits += line.amountPaise;
    } else {
      totalCredits += line.amountPaise;
    }
  }

  if (totalDebits <= 0 || totalDebits !== totalCredits) {
    throw new LedgerError(
      'UNBALANCED_JOURNAL',
      `Journal does not balance: debits=${totalDebits}, credits=${totalCredits}`,
    );
  }

  const currency = input.currency ?? 'INR';
  const [journal] = await tx
    .insert(ledgerJournals)
    .values({
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      idempotencyKey: input.idempotencyKey,
      description: input.description,
      currency,
    })
    .returning();

  if (!journal) {
    throw new Error('Failed to insert ledger journal');
  }

  await tx.insert(ledgerEntries).values(
    input.lines.map((line) => ({
      journalId: journal.id,
      accountId: line.accountId,
      direction: line.direction,
      amountPaise: line.amountPaise,
      currency,
    })),
  );

  return journal;
}

export interface AllocationLedgerInput {
  paymentAllocationId: string;
  merchantOrderId: string;
  merchantId: string;
  grossAmountPaise: number;
  commissionPaise: number;
  merchantPayablePaise: number;
}

/**
 * Records double-entry journal, merchant payables, and platform commissions
 * for a successful parent-order payment capture.
 */
export async function recordPaymentCaptureLedger(
  tx: DbOrTx,
  input: {
    paymentAttemptId: string;
    orderId: string;
    totalPaise: number;
    platformDiscountPaise?: number;
    currency?: string;
    allocations: AllocationLedgerInput[];
  },
): Promise<LedgerJournal> {
  const currency = input.currency ?? 'INR';
  const platformDiscountPaise = input.platformDiscountPaise ?? 0;

  const clearingAcct = await ensureLedgerAccount(tx, {
    code: 'CUSTOMER_CLEARING',
    name: 'Customer Collection Clearing',
    accountType: 'ASSET',
    currency,
  });

  const commissionAcct = await ensureLedgerAccount(tx, {
    code: 'PLATFORM_COMMISSION_PAYABLE',
    name: 'Platform Commission Revenue',
    accountType: 'REVENUE',
    currency,
  });

  const lines: JournalLineInput[] = [];
  if (input.totalPaise > 0) {
    lines.push({
      accountId: clearingAcct.id,
      direction: 'DEBIT',
      amountPaise: input.totalPaise,
    });
  }

  if (platformDiscountPaise > 0) {
    const promoExpenseAcct = await ensureLedgerAccount(tx, {
      code: 'PLATFORM_PROMOTION_EXPENSE',
      name: 'Platform Funded Promotion Expense',
      accountType: 'EXPENSE',
      currency,
    });
    lines.push({
      accountId: promoExpenseAcct.id,
      direction: 'DEBIT',
      amountPaise: platformDiscountPaise,
    });
  }

  for (const alloc of input.allocations) {
    if (alloc.merchantPayablePaise > 0) {
      const merchantAcct = await ensureLedgerAccount(tx, {
        code: `MERCHANT_PAYABLE:${alloc.merchantId}`,
        name: `Merchant Payable (${alloc.merchantId})`,
        accountType: 'LIABILITY',
        merchantId: alloc.merchantId,
        currency,
      });

      lines.push({
        accountId: merchantAcct.id,
        direction: 'CREDIT',
        amountPaise: alloc.merchantPayablePaise,
      });
    }

    if (alloc.commissionPaise > 0) {
      lines.push({
        accountId: commissionAcct.id,
        direction: 'CREDIT',
        amountPaise: alloc.commissionPaise,
      });
    }

    await tx
      .insert(merchantPayables)
      .values({
        merchantId: alloc.merchantId,
        merchantOrderId: alloc.merchantOrderId,
        paymentAllocationId: alloc.paymentAllocationId,
        amountPaise: alloc.merchantPayablePaise,
        status: 'available',
        currency,
      })
      .onConflictDoNothing({ target: merchantPayables.paymentAllocationId });

    await tx
      .insert(platformCommissions)
      .values({
        merchantId: alloc.merchantId,
        merchantOrderId: alloc.merchantOrderId,
        paymentAllocationId: alloc.paymentAllocationId,
        amountPaise: alloc.commissionPaise,
        currency,
      })
      .onConflictDoNothing({ target: platformCommissions.paymentAllocationId });
  }

  return postBalancedJournal(tx, {
    referenceType: 'payment_attempt',
    referenceId: input.paymentAttemptId,
    idempotencyKey: `capture:${input.paymentAttemptId}`,
    description: `Payment capture for order ${input.orderId}`,
    currency,
    lines,
  });
}

/**
 * Records a compensating double-entry reversal journal for a refund.
 * Historical entries are never mutated.
 */
export async function recordRefundLedger(
  tx: DbOrTx,
  input: {
    refundId: string;
    merchantId: string;
    grossRefundPaise: number;
    commissionReversedPaise: number;
    merchantDeductionPaise: number;
    currency?: string;
  },
): Promise<LedgerJournal> {
  const currency = input.currency ?? 'INR';

  const clearingAcct = await ensureLedgerAccount(tx, {
    code: 'CUSTOMER_CLEARING',
    name: 'Customer Collection Clearing',
    accountType: 'ASSET',
    currency,
  });

  const commissionAcct = await ensureLedgerAccount(tx, {
    code: 'PLATFORM_COMMISSION_PAYABLE',
    name: 'Platform Commission Revenue',
    accountType: 'REVENUE',
    currency,
  });

  const merchantAcct = await ensureLedgerAccount(tx, {
    code: `MERCHANT_PAYABLE:${input.merchantId}`,
    name: `Merchant Payable (${input.merchantId})`,
    accountType: 'LIABILITY',
    merchantId: input.merchantId,
    currency,
  });

  const lines: JournalLineInput[] = [];
  if (input.merchantDeductionPaise > 0) {
    lines.push({
      accountId: merchantAcct.id,
      direction: 'DEBIT',
      amountPaise: input.merchantDeductionPaise,
    });
  }
  if (input.commissionReversedPaise > 0) {
    lines.push({
      accountId: commissionAcct.id,
      direction: 'DEBIT',
      amountPaise: input.commissionReversedPaise,
    });
  }
  lines.push({
    accountId: clearingAcct.id,
    direction: 'CREDIT',
    amountPaise: input.grossRefundPaise,
  });

  return postBalancedJournal(tx, {
    referenceType: 'refund',
    referenceId: input.refundId,
    idempotencyKey: `refund:${input.refundId}`,
    description: `Refund reversal ${input.refundId}`,
    currency,
    lines,
  });
}

export async function getMerchantLedgerSummary(db: Database, merchantId: string) {
  const payables = await db
    .select()
    .from(merchantPayables)
    .where(eq(merchantPayables.merchantId, merchantId))
    .orderBy(desc(merchantPayables.createdAt));

  const commissions = await db
    .select()
    .from(platformCommissions)
    .where(eq(platformCommissions.merchantId, merchantId))
    .orderBy(desc(platformCommissions.createdAt));

  const [acct] = await db
    .select()
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.code, `MERCHANT_PAYABLE:${merchantId}`))
    .limit(1);

  const entries = acct
    ? await db
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.accountId, acct.id))
        .orderBy(desc(ledgerEntries.createdAt))
    : [];

  let balancePaise = 0;
  for (const e of entries) {
    balancePaise += e.direction === 'CREDIT' ? e.amountPaise : -e.amountPaise;
  }

  return {
    balancePaise,
    payables,
    commissions,
    entries,
  };
}

export async function getPlatformLedgerSummary(db: Database) {
  const accounts = await db.select().from(ledgerAccounts);
  const allEntries = await db.select().from(ledgerEntries).orderBy(desc(ledgerEntries.createdAt));
  const journals = await db
    .select()
    .from(ledgerJournals)
    .orderBy(desc(ledgerJournals.createdAt))
    .limit(50);

  let totalDebitsPaise = 0;
  let totalCreditsPaise = 0;
  for (const entry of allEntries) {
    if (entry.direction === 'DEBIT') totalDebitsPaise += entry.amountPaise;
    else totalCreditsPaise += entry.amountPaise;
  }

  return {
    isBalanced: totalDebitsPaise === totalCreditsPaise,
    totalDebitsPaise,
    totalCreditsPaise,
    accounts,
    journals,
    recentEntries: allEntries.slice(0, 50),
  };
}

export * from './reconciliation.js';
