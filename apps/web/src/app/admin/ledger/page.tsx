import { LogoutButton } from '@/components/logout-button';
import { requireAdminPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getDb } from '@ecommerce/db';
import { getPlatformLedgerSummary } from '@ecommerce/ledger';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminLedgerPage() {
  await requireAdminPage();
  const summary = await getPlatformLedgerSummary(getDb());

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <Link href="/admin" className="text-sm text-neutral-500 hover:underline">
            ← Admin Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Platform Financial Ledger</h1>
        </div>
        <LogoutButton redirectTo="/admin/login" />
      </header>

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Total Debits</p>
          <p className="mt-1 text-2xl font-bold">{formatInrFromPaise(summary.totalDebitsPaise)}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Total Credits</p>
          <p className="mt-1 text-2xl font-bold">{formatInrFromPaise(summary.totalCreditsPaise)}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Ledger Integrity</p>
          <p
            className={`mt-1 text-2xl font-bold ${
              summary.isBalanced ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {summary.isBalanced ? 'Balanced' : 'Unbalanced'}
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">
          Recent Journals ({summary.journals.length})
        </h2>
        {summary.journals.length === 0 ? (
          <p className="text-sm text-neutral-500">No ledger journals recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 text-xs uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-4">Reference</th>
                  <th className="py-2 pr-4">Description</th>
                  <th className="py-2">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {summary.journals.map((j) => (
                  <tr key={j.id}>
                    <td className="py-2 pr-4 font-mono text-xs">
                      {j.referenceType}:{j.referenceId.slice(0, 8)}
                    </td>
                    <td className="py-2 pr-4">{j.description}</td>
                    <td className="py-2 text-neutral-500">
                      {j.createdAt.toISOString().slice(0, 19).replace('T', ' ')}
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
