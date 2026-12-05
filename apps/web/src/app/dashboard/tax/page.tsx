import { getDb } from '@ecommerce/db';
import {
  DRAFT_REPORT_DISCLAIMER,
  generateTaxSummaryReport,
  getMerchantTaxProfile,
} from '@ecommerce/tax';
import Link from 'next/link';
import { requireMerchantPage } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export default async function MerchantTaxDashboardPage() {
  const ctx = await requireMerchantPage();
  const db = getDb();

  const [profile, report] = await Promise.all([
    getMerchantTaxProfile(db, ctx.session.merchantMembership!.merchantId, {
      actorUserId: ctx.session.user.id,
      includeSensitive: false,
    }),
    generateTaxSummaryReport(db, {
      merchantId: ctx.session.merchantMembership!.merchantId,
    }),
  ]);

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tax &amp; GST Profile</h1>
          <p className="mt-1 text-sm text-amber-800">{DRAFT_REPORT_DISCLAIMER}</p>
        </div>
        <Link
          href="/dashboard"
          className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Back to Dashboard
        </Link>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Registered Tax Profile</h2>
        {profile ? (
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Legal Business Name</dt>
              <dd className="font-medium text-slate-900">{profile.legalBusinessName}</dd>
            </div>
            <div>
              <dt className="text-slate-500">State / Code</dt>
              <dd className="font-medium text-slate-900">
                {profile.state} ({profile.stateCode})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Registration</dt>
              <dd className="font-medium text-slate-900">
                {profile.registrationType} ({profile.gstRegistrationStatus})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Invoice Prefix</dt>
              <dd className="font-medium text-slate-900">{profile.invoicePrefix}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Verification</dt>
              <dd className="font-medium text-slate-900">{profile.verificationStatus}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            No tax profile configured yet. Use `/api/dashboard/tax/profile` to configure GSTIN, state code, and invoice prefix.
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Taxable Sales</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.grossTaxablePaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Output GST</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.cgstPaise + report.totals.sgstPaise + report.totals.igstPaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">TCS Withheld</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.tcsPayablePaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">TDS Withheld</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.tdsPayablePaise)}
          </div>
        </div>
      </section>
    </main>
  );
}
