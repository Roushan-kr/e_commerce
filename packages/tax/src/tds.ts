import {
  type Database,
  and,
  eq,
  merchantOrders,
  merchantTaxProfiles,
  ne,
  platformTaxProfiles,
  sql,
  tdsRecords,
} from '@ecommerce/db';
import { ensureLedgerAccount, postBalancedJournal } from '@ecommerce/ledger';
import { TaxError } from './types';

function toPeriodMonth(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export async function recordSuborderTds(
  db: Database,
  input: { merchantOrderId: string; postToLedger?: boolean },
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tdsRecords)
      .where(eq(tdsRecords.merchantOrderId, input.merchantOrderId))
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

    const [platformProfile] = await tx.select().from(platformTaxProfiles).limit(1);
    const baseTdsRateBps = platformProfile?.tdsRateBps ?? 100;
    const tdsThresholdPaise = platformProfile?.tdsThresholdPaise ?? 50_000_000;

    const [merchantProfile] = await tx
      .select()
      .from(merchantTaxProfiles)
      .where(eq(merchantTaxProfiles.merchantId, suborder.merchantId))
      .limit(1);

    const panAvailable = Boolean(merchantProfile?.pan && merchantProfile.pan.trim().length === 10);
    const panVerified = Boolean(
      panAvailable && merchantProfile?.verificationStatus === 'verified',
    );

    const [agg] = await tx
      .select({
        cumulativeGross: sql<number>`coalesce(sum(${merchantOrders.subtotalPaise}), 0)::int`,
      })
      .from(merchantOrders)
      .where(
        and(
          eq(merchantOrders.merchantId, suborder.merchantId),
          ne(merchantOrders.status, 'cancelled'),
        ),
      );

    const cumulativeGrossPaise = agg?.cumulativeGross ?? suborder.subtotalPaise;
    const belowThreshold = cumulativeGrossPaise < tdsThresholdPaise;

    const effectiveRateBps = belowThreshold ? 0 : panAvailable ? baseTdsRateBps : 2000;
    const grossAmountPaise = suborder.subtotalPaise;
    const tdsAmountPaise = belowThreshold
      ? 0
      : Math.round((grossAmountPaise * effectiveRateBps) / 10_000);

    const status = belowThreshold
      ? 'calculated'
      : !panAvailable
        ? 'flagged_missing_pan'
        : 'payable';

    const periodMonth = toPeriodMonth(suborder.createdAt);

    let ledgerJournalId: string | null = null;
    if (input.postToLedger && tdsAmountPaise > 0) {
      const merchantPayable = await ensureLedgerAccount(tx, {
        code: `MERCHANT_PAYABLE:${suborder.merchantId}`,
        name: `Merchant Payable (${suborder.merchantId})`,
        accountType: 'LIABILITY',
        merchantId: suborder.merchantId,
      });
      const tdsPayable = await ensureLedgerAccount(tx, {
        code: 'TDS_PAYABLE_PLATFORM',
        name: 'Platform Section 194-O TDS Payable',
        accountType: 'LIABILITY',
      });

      const journal = await postBalancedJournal(tx, {
        referenceType: 'tds_withholding',
        referenceId: suborder.id,
        idempotencyKey: `tds_withholding:${suborder.id}`,
        description: `Section 194-O TDS withholding for ${suborder.merchantOrderNumber}`,
        lines: [
          {
            accountId: merchantPayable.id,
            direction: 'DEBIT',
            amountPaise: tdsAmountPaise,
          },
          {
            accountId: tdsPayable.id,
            direction: 'CREDIT',
            amountPaise: tdsAmountPaise,
          },
        ],
      });
      ledgerJournalId = journal.id;
    }

    const [created] = await tx
      .insert(tdsRecords)
      .values({
        merchantId: suborder.merchantId,
        merchantOrderId: suborder.id,
        orderId: suborder.orderId,
        periodMonth,
        grossAmountPaise,
        tdsRateBps: effectiveRateBps,
        tdsAmountPaise,
        panAvailable,
        panVerified,
        exemptionApplied: belowThreshold,
        status,
        ledgerJournalId,
        notes: belowThreshold
          ? `Below Section 194-O threshold (${tdsThresholdPaise} paise)`
          : !panAvailable
            ? 'PAN missing — flagged for compliance review (20% rate applied)'
            : null,
      })
      .returning();

    return created;
  });
}
