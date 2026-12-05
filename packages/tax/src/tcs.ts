import {
  type Database,
  eq,
  merchantOrders,
  merchantTaxProfiles,
  platformTaxProfiles,
  tcsRecords,
} from '@ecommerce/db';
import { ensureLedgerAccount, postBalancedJournal } from '@ecommerce/ledger';
import { TaxError } from './types';

function toPeriodMonth(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export async function recordSuborderTcs(
  db: Database,
  input: { merchantOrderId: string; postToLedger?: boolean },
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tcsRecords)
      .where(eq(tcsRecords.merchantOrderId, input.merchantOrderId))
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
    const tcsRateBps = platformProfile?.tcsRateBps ?? 50;

    const [merchantProfile] = await tx
      .select()
      .from(merchantTaxProfiles)
      .where(eq(merchantTaxProfiles.merchantId, suborder.merchantId))
      .limit(1);

    const isTcsApplicable =
      !merchantProfile ||
      (merchantProfile.registrationType === 'regular' &&
        merchantProfile.gstRegistrationStatus === 'active');

    const taxableValuePaise = suborder.taxableAmountPaise || suborder.subtotalPaise;
    const tcsAmountPaise = isTcsApplicable
      ? Math.round((taxableValuePaise * tcsRateBps) / 10_000)
      : 0;

    const periodMonth = toPeriodMonth(suborder.createdAt);

    let ledgerJournalId: string | null = null;
    if (input.postToLedger && tcsAmountPaise > 0) {
      const merchantPayable = await ensureLedgerAccount(tx, {
        code: `MERCHANT_PAYABLE:${suborder.merchantId}`,
        name: `Merchant Payable (${suborder.merchantId})`,
        accountType: 'LIABILITY',
        merchantId: suborder.merchantId,
      });
      const tcsPayable = await ensureLedgerAccount(tx, {
        code: 'TCS_PAYABLE_PLATFORM',
        name: 'Platform Section 52 TCS Payable',
        accountType: 'LIABILITY',
      });

      const journal = await postBalancedJournal(tx, {
        referenceType: 'tcs_withholding',
        referenceId: suborder.id,
        idempotencyKey: `tcs_withholding:${suborder.id}`,
        description: `Section 52 TCS withholding for ${suborder.merchantOrderNumber}`,
        lines: [
          {
            accountId: merchantPayable.id,
            direction: 'DEBIT',
            amountPaise: tcsAmountPaise,
          },
          {
            accountId: tcsPayable.id,
            direction: 'CREDIT',
            amountPaise: tcsAmountPaise,
          },
        ],
      });
      ledgerJournalId = journal.id;
    }

    const [created] = await tx
      .insert(tcsRecords)
      .values({
        merchantId: suborder.merchantId,
        merchantOrderId: suborder.id,
        orderId: suborder.orderId,
        periodMonth,
        taxableValuePaise,
        tcsRateBps: isTcsApplicable ? tcsRateBps : 0,
        tcsAmountPaise,
        status: tcsAmountPaise > 0 ? 'payable' : 'calculated',
        ledgerJournalId,
        notes: isTcsApplicable ? null : 'Merchant not regular/active GSTIN — TCS exempt',
      })
      .returning();

    return created;
  });
}
