import { formatInrFromPaise } from '@/lib/money';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import {
  getMarketplaceProducts,
  getMerchantProducts,
  resolveTenantByHost,
} from '@ecommerce/tenancy';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const headerList = await headers();
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host');
  const env = getEnv();
  const db = getDb();

  const tenant = await resolveTenantByHost(host, db, env.ROOT_DOMAIN);

  if (tenant.mode === 'not_found') {
    notFound();
  }

  if (tenant.mode === 'merchant') {
    const items = await getMerchantProducts(db, tenant.merchant.id);

    return (
      <main className="mx-auto max-w-5xl px-6 py-10">
        <header
          className="mb-8 rounded-xl p-6 text-white shadow-sm"
          style={{ backgroundColor: tenant.merchant.brandPrimaryColor }}
        >
          <p className="text-xs font-medium uppercase tracking-wider opacity-80">
            Independent Merchant Storefront
          </p>
          <h1 className="mt-1 text-3xl font-bold">{tenant.merchant.name}</h1>
          {tenant.merchant.description && (
            <p className="mt-2 text-sm opacity-95">{tenant.merchant.description}</p>
          )}
          <p className="mt-2 text-xs opacity-85">
            Hostname: <code>{tenant.hostname}</code>
            {tenant.merchant.contactEmail ? ` · Contact: ${tenant.merchant.contactEmail}` : ''}
          </p>
        </header>

        <section>
          <h2 className="mb-4 text-xl font-semibold">Catalogue ({items.length})</h2>
          {items.length === 0 ? (
            <p className="text-neutral-600">No active products yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={`/products/${item.slug}`}
                  className="block rounded-lg border border-neutral-200 bg-white p-5 shadow-xs transition hover:border-neutral-400"
                >
                  {item.images[0] && (
                    <img
                      src={item.images[0]}
                      alt={item.title}
                      className="mb-3 h-40 w-full rounded object-cover"
                    />
                  )}
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  {item.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-neutral-600">{item.description}</p>
                  )}
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-base font-bold text-neutral-900">
                      {formatInrFromPaise(item.pricePaise)}
                    </span>
                    {item.compareAtPricePaise != null && item.compareAtPricePaise > item.pricePaise && (
                      <span className="text-xs text-neutral-400 line-through">
                        {formatInrFromPaise(item.compareAtPricePaise)}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    );
  }

  const marketplaceItems = await getMarketplaceProducts(db);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-xs">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Central Marketplace
          </p>
          <h1 className="mt-1 text-3xl font-bold">{env.APP_NAME}</h1>
          <p className="mt-2 text-sm text-neutral-600">
            Showing active products from approved merchants. Host: <code>{tenant.hostname}</code>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link
            href="/cart"
            className="rounded-lg border border-neutral-300 px-3 py-2 font-medium hover:bg-neutral-100"
          >
            Cart
          </Link>
          <Link
            href="/orders"
            className="rounded-lg border border-neutral-300 px-3 py-2 font-medium hover:bg-neutral-100"
          >
            My Orders
          </Link>
          <Link
            href="/notifications"
            className="rounded-lg border border-neutral-300 px-3 py-2 font-medium hover:bg-neutral-100"
          >
            Notifications
          </Link>
          <Link
            href="/support"
            className="rounded-lg border border-neutral-300 px-3 py-2 font-medium hover:bg-neutral-100"
          >
            Support
          </Link>
          <Link
            href="/dashboard/login"
            className="rounded-lg border border-neutral-300 px-3 py-2 font-medium hover:bg-neutral-100"
          >
            Merchant Login
          </Link>
          <Link
            href="/admin/login"
            className="rounded-lg bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800"
          >
            Admin Login
          </Link>
        </div>
      </header>

      <section>
        <h2 className="mb-4 text-xl font-semibold">
          Marketplace Products ({marketplaceItems.length})
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {marketplaceItems.map(({ product, merchant }) => (
            <Link
              key={product.id}
              href={`/products/${product.slug}`}
              className="block rounded-lg border border-neutral-200 bg-white p-5 shadow-xs transition hover:border-neutral-400"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                  style={{ backgroundColor: merchant.brandPrimaryColor }}
                >
                  {merchant.name}
                </span>
                <span className="text-xs text-neutral-500">{merchant.slug}</span>
              </div>
              {product.images[0] && (
                <img
                  src={product.images[0]}
                  alt={product.title}
                  className="mt-3 h-40 w-full rounded object-cover"
                />
              )}
              <h3 className="mt-3 text-lg font-semibold">{product.title}</h3>
              {product.description && (
                <p className="mt-1 line-clamp-2 text-sm text-neutral-600">{product.description}</p>
              )}
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-base font-bold text-neutral-900">
                  {formatInrFromPaise(product.pricePaise)}
                </span>
                {product.compareAtPricePaise != null &&
                  product.compareAtPricePaise > product.pricePaise && (
                    <span className="text-xs text-neutral-400 line-through">
                      {formatInrFromPaise(product.compareAtPricePaise)}
                    </span>
                  )}
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
