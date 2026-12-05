import { LogoutButton } from '@/components/logout-button';
import { requireAdminPage } from '@/lib/auth';
import { getDb, merchants } from '@ecommerce/db';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const session = await requireAdminPage();
  const db = getDb();
  const allMerchants = await db.select({ status: merchants.status }).from(merchants);

  const approvedCount = allMerchants.filter((m) => m.status === 'APPROVED').length;
  const pendingCount = allMerchants.filter((m) => m.status === 'UNDER_REVIEW').length;
  const suspendedCount = allMerchants.filter((m) => m.status === 'SUSPENDED').length;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Platform Administration
          </p>
          <h1 className="mt-1 text-2xl font-bold">Welcome, {session.user.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/merchants/new"
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            + Onboard Merchant
          </Link>
          <LogoutButton redirectTo="/admin/login" />
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Total Merchants</p>
          <p className="mt-1 text-3xl font-bold">{allMerchants.length}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Approved</p>
          <p className="mt-1 text-3xl font-bold text-emerald-700">{approvedCount}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Pending Review</p>
          <p className="mt-1 text-3xl font-bold text-amber-700">{pendingCount}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Suspended</p>
          <p className="mt-1 text-3xl font-bold text-red-700">{suspendedCount}</p>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/admin/merchants"
          className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Manage All Merchants →
        </Link>
        <Link
          href="/admin/ledger"
          className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Platform Ledger →
        </Link>
        <Link
          href="/admin/promotions"
          className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Promotions →
        </Link>
        <Link
          href="/admin/reviews"
          className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Reviews →
        </Link>
        <Link
          href="/admin/support"
          className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Support →
        </Link>
        <Link
          href="/admin/notifications"
          className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Notifications →
        </Link>
      </div>
    </main>
  );
}
