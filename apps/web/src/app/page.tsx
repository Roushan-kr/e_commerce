import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import {
  getMarketplaceProducts,
  getMerchantProducts,
  resolveTenantByHost,
} from '@ecommerce/tenancy';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

function formatInrFromPaise(paise: number): string {
  const rupees = (paise / 100).toFixed(2);
  return `₹${rupees}`;
}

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
          <p className="mt-2 text-sm opacity-90">
            Hostname: <code>{tenant.hostname}</code> · Tenant ID:{' '}
            <code>{tenant.merchant.id}</code>
          </p>
        </header>

        <section>
          <h2 className="mb-4 text-xl font-semibold">Catalogue ({items.length})</h2>
          {items.length === 0 ? (
            <p className="text-neutral-600">No active products yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="rounded-lg border border-neutral-200 bg-white p-5 shadow-xs"
                >
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  {item.description && (
                    <p className="mt-1 text-sm text-neutral-600">{item.description}</p>
                  )}
                  <p className="mt-4 text-base font-bold text-neutral-900">
                    {formatInrFromPaise(item.pricePaise)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    );
  }

  // Central Marketplace mode
  const marketplaceItems = await getMarketplaceProducts(db);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 rounded-xl border border-neutral-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          Central Marketplace
        </p>
        <h1 className="mt-1 text-3xl font-bold">{env.APP_NAME}</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Showing products from all approved merchants. Host: <code>{tenant.hostname}</code>
        </p>
      </header>

      <section>
        <h2 className="mb-4 text-xl font-semibold">
          Marketplace Products ({marketplaceItems.length})
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {marketplaceItems.map(({ product, merchant }) => (
            <article
              key={product.id}
              className="rounded-lg border border-neutral-200 bg-white p-5 shadow-xs"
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
              <h3 className="mt-3 text-lg font-semibold">{product.title}</h3>
              {product.description && (
                <p className="mt-1 text-sm text-neutral-600">{product.description}</p>
              )}
              <p className="mt-4 text-base font-bold text-neutral-900">
                {formatInrFromPaise(product.pricePaise)}
              </p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
