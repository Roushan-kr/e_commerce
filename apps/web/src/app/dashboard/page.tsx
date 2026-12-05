import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { eq, getDb, products } from '@ecommerce/db';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantDashboardPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const db = getDb();

  const storeProducts = await db
    .select({ status: products.status })
    .from(products)
    .where(eq(products.merchantId, membership.merchantId));

  const activeCount = storeProducts.filter((p) => p.status === 'active').length;
  const draftCount = storeProducts.filter((p) => p.status === 'draft').length;
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Merchant Dashboard · {membership.role}
          </p>
          <h1 className="mt-1 text-2xl font-bold">{membership.merchantName}</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Signed in as {session.user.email} · Store URL:{' '}
            <a href={storeUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
              {storeUrl}
            </a>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/products/new"
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            + Add Product
          </Link>
          <LogoutButton redirectTo="/dashboard/login" />
        </div>
      </header>

      {membership.merchantStatus !== 'APPROVED' && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Your store status is currently <strong>{membership.merchantStatus}</strong>. Product
          management and storefront publishing are enabled once approved by the platform owner.
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Total Products</p>
          <p className="mt-1 text-3xl font-bold">{storeProducts.length}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Active Products</p>
          <p className="mt-1 text-3xl font-bold text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-sm text-neutral-500">Draft Products</p>
          <p className="mt-1 text-3xl font-bold text-amber-700">{draftCount}</p>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/dashboard/products"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Manage Products →
        </Link>
        <Link
          href="/dashboard/orders"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Manage Orders →
        </Link>
        <Link
          href="/dashboard/shipping"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Shipments →
        </Link>
        <Link
          href="/dashboard/settings/pickup-addresses"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Pickup Addresses →
        </Link>
        <Link
          href="/dashboard/ledger"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Financial Ledger →
        </Link>
        <Link
          href="/dashboard/promotions"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Promotions →
        </Link>
        <Link
          href="/dashboard/reviews"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Reviews →
        </Link>
        <Link
          href="/dashboard/support"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Support →
        </Link>
        <Link
          href="/dashboard/notifications"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Notifications →
        </Link>
        <Link
          href="/dashboard/settings"
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-100"
        >
          Store Settings →
        </Link>
      </div>
    </main>
  );
}
