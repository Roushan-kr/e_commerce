import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getDb } from '@ecommerce/db';
import { getMerchantLedgerSummary } from '@ecommerce/ledger';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantLedgerPage() {
  const { membership } = await requireMerchantPage();
  const summary = await getMerchantLedgerSummary(getDb(), membership.merchantId);

  const totalCommissionsPaise = summary.commissions.reduce((acc, c) => acc + c.amountPaise, 0);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
            ← Dashboard Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Financial Ledger & Payables</h1>
        </div>
        <LogoutButton redirectTo="/dashboard/login" />
      </header>

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Net Payable Balance</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {formatInrFromPaise(summary.balancePaise)}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Total Platform Commissions</p>
          <p className="mt-1 text-2xl font-bold">{formatInrFromPaise(totalCommissionsPaise)}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Ledger Entries</p>
          <p className="mt-1 text-2xl font-bold">{summary.entries.length}</p>
        </div>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Payables ({summary.payables.length})</h2>
        {summary.payables.length === 0 ? (
          <p className="text-sm text-neutral-500">No payables recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 text-xs uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-4">Suborder</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {summary.payables.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-4 font-mono text-xs">{p.merchantOrderId.slice(0, 8)}</td>
                    <td className="py-2 pr-4 font-semibold">
                      {formatInrFromPaise(p.amountPaise)}
                    </td>
                    <td className="py-2 pr-4 uppercase text-xs">{p.status}</td>
                    <td className="py-2 text-neutral-500">
                      {p.createdAt.toISOString().slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
