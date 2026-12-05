import {
  asc,
  desc,
  getDb,
  merchantTaxProfiles,
  taxClassifications,
  taxConfigAuditLogs,
} from '@ecommerce/db';
import {
  DRAFT_REPORT_DISCLAIMER,
  generateTaxSummaryReport,
  getPlatformTaxProfile,
} from '@ecommerce/tax';
import Link from 'next/link';
import { requireAdminPage } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export default async function AdminTaxPage() {
  await requireAdminPage();
  const db = getDb();

  const [platform, merchants, classifications, report, auditLogs] = await Promise.all([
    getPlatformTaxProfile(db),
    db.select().from(merchantTaxProfiles).orderBy(asc(merchantTaxProfiles.legalBusinessName)),
    db.select().from(taxClassifications).orderBy(asc(taxClassifications.code)),
    generateTaxSummaryReport(db, {}),
    db
      .select()
      .from(taxConfigAuditLogs)
      .orderBy(desc(taxConfigAuditLogs.createdAt))
      .limit(20),
  ]);

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Indian Tax Engine, GST &amp; Compliance
          </h1>
          <p className="mt-1 text-sm text-amber-800">{DRAFT_REPORT_DISCLAIMER}</p>
        </div>
        <div className="flex gap-3">
          <a
            href="/api/admin/tax/reports?format=csv"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Download Draft CSV Report
          </a>
          <Link
            href="/admin"
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Back to Admin
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Taxable Sales</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.grossTaxablePaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Output GST (CGST+SGST+IGST)</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.cgstPaise + report.totals.sgstPaise + report.totals.igstPaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">TCS Collected (Sec 52)</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.tcsPayablePaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">TDS Deducted (Sec 194-O)</div>
          <div className="mt-1 text-xl font-semibold text-slate-900">
            {formatInr(report.totals.tdsPayablePaise)}
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Platform Tax Profile</h2>
        {platform ? (
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Legal Name</dt>
              <dd className="font-medium text-slate-900">{platform.legalName}</dd>
            </div>
            <div>
              <dt className="text-slate-500">GSTIN / State</dt>
              <dd className="font-medium text-slate-900">
                {platform.gstin} ({platform.stateCode})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">TCS / TDS Rate</dt>
              <dd className="font-medium text-slate-900">
                {(platform.tcsRateBps / 100).toFixed(2)}% / {(platform.tdsRateBps / 100).toFixed(2)}%
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Commission GST</dt>
              <dd className="font-medium text-slate-900">
                {(platform.commissionGstRateBps / 100).toFixed(2)}%
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No platform tax profile configured.</p>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Merchant Tax Profiles</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2 pr-4">Legal Name</th>
                <th className="py-2 pr-4">State</th>
                <th className="py-2 pr-4">Registration</th>
                <th className="py-2 pr-4">Prefix</th>
                <th className="py-2">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {merchants.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-4 font-medium text-slate-900">{m.legalBusinessName}</td>
                  <td className="py-2 pr-4 text-slate-700">
                    {m.state} ({m.stateCode})
                  </td>
                  <td className="py-2 pr-4 text-slate-700">
                    {m.registrationType} / {m.gstRegistrationStatus}
                  </td>
                  <td className="py-2 pr-4 text-slate-700">{m.invoicePrefix}</td>
                  <td className="py-2 text-slate-700">{m.verificationStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Tax Classifications (HSN/SAC)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">HSN/SAC</th>
                <th className="py-2 pr-4">GST Rate</th>
                <th className="py-2">Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classifications.map((c) => (
                <tr key={c.id}>
                  <td className="py-2 pr-4 font-medium text-slate-900">{c.code}</td>
                  <td className="py-2 pr-4 text-slate-700">{c.name}</td>
                  <td className="py-2 pr-4 text-slate-700">{c.hsnSacCode}</td>
                  <td className="py-2 pr-4 text-slate-700">{(c.gstRateBps / 100).toFixed(2)}%</td>
                  <td className="py-2 text-slate-700">{c.pricingMode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Recent Tax Config Audit Logs</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2 pr-4">Entity</th>
                <th className="py-2 pr-4">Field</th>
                <th className="py-2 pr-4">Reason</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-4 font-medium text-slate-800">{log.entityType}</td>
                  <td className="py-2 pr-4 text-slate-700">{log.fieldName}</td>
                  <td className="py-2 pr-4 text-slate-600">{log.reason ?? '—'}</td>
                  <td className="py-2 text-slate-500">{log.createdAt.toISOString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
