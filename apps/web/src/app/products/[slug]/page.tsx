import { AddToCartButton } from '@/components/add-to-cart-button';
import { formatInrFromPaise } from '@/lib/money';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { getProductReviewsAndStats } from '@ecommerce/reviews';
import {
  getMarketplaceProductBySlug,
  getMerchantProductBySlug,
  resolveTenantByHost,
} from '@ecommerce/tenancy';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const headerList = await headers();
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host');
  const env = getEnv();
  const db = getDb();

  const tenant = await resolveTenantByHost(host, db, env.ROOT_DOMAIN);
  if (tenant.mode === 'not_found') {
    notFound();
  }

  if (tenant.mode === 'merchant') {
    const product = await getMerchantProductBySlug(db, tenant.merchant.id, slug);
    if (!product) {
      notFound();
    }
    const reviewData = await getProductReviewsAndStats(db, product.id);

    return (
      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link href="/" className="text-sm text-neutral-500 hover:underline">
          ← Back to {tenant.merchant.name}
        </Link>
        <div className="mt-6 rounded-xl border border-neutral-200 bg-white p-8">
          {product.images[0] && (
            <img
              src={product.images[0]}
              alt={product.title}
              className="mb-6 max-h-80 w-full rounded-lg object-cover"
            />
          )}
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            {tenant.merchant.name} · SKU: {product.sku ?? 'N/A'}
          </p>
          <h1 className="mt-2 text-3xl font-bold">{product.title}</h1>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-2xl font-bold">{formatInrFromPaise(product.pricePaise)}</span>
            {product.compareAtPricePaise != null &&
              product.compareAtPricePaise > product.pricePaise && (
                <span className="text-sm text-neutral-400 line-through">
                  {formatInrFromPaise(product.compareAtPricePaise)}
                </span>
              )}
          </div>
          <p className="mt-2 text-sm text-neutral-600">
            {product.stockQuantity > 0
              ? `In stock (${product.stockQuantity} available)`
              : 'Out of stock'}
          </p>
          {product.description && (
            <p className="mt-6 text-neutral-700">{product.description}</p>
          )}
          <AddToCartButton
            productId={product.id}
            disabled={product.stockQuantity - product.reservedQuantity <= 0}
          />
        </div>
        <section className="mt-8 rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-lg font-semibold">
            Customer Reviews ({reviewData.stats.totalPublished} · Avg {reviewData.stats.averageRating}/5)
          </h2>
          {reviewData.reviews.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">No published reviews yet.</p>
          ) : (
            <ul className="mt-4 space-y-3 text-sm">
              {reviewData.reviews.map((r) => (
                <li key={r.id} className="border-t border-neutral-200 pt-3">
                  <p className="font-semibold">
                    {r.rating}/5 — {r.title} <span className="font-normal text-neutral-500">by {r.authorName}</span>
                  </p>
                  <p className="mt-1 text-neutral-700">{r.body}</p>
                  {r.merchantReply && (
                    <p className="mt-2 rounded bg-neutral-50 p-2 text-xs text-neutral-600">
                      Store reply: {r.merchantReply}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    );
  }

  // Marketplace mode
  const match = await getMarketplaceProductBySlug(db, slug);
  if (!match) {
    notFound();
  }

  const { product, merchant } = match;
  const reviewData = await getProductReviewsAndStats(db, product.id);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <Link href="/" className="text-sm text-neutral-500 hover:underline">
        ← Back to {env.APP_NAME}
      </Link>
      <div className="mt-6 rounded-xl border border-neutral-200 bg-white p-8">
        {product.images[0] && (
          <img
            src={product.images[0]}
            alt={product.title}
            className="mb-6 max-h-80 w-full rounded-lg object-cover"
          />
        )}
        <span
          className="inline-block rounded-full px-3 py-1 text-xs font-medium text-white"
          style={{ backgroundColor: merchant.brandPrimaryColor }}
        >
          Sold by {merchant.name}
        </span>
        <h1 className="mt-3 text-3xl font-bold">{product.title}</h1>
        <div className="mt-4 flex items-baseline gap-3">
          <span className="text-2xl font-bold">{formatInrFromPaise(product.pricePaise)}</span>
          {product.compareAtPricePaise != null &&
            product.compareAtPricePaise > product.pricePaise && (
              <span className="text-sm text-neutral-400 line-through">
                {formatInrFromPaise(product.compareAtPricePaise)}
              </span>
            )}
        </div>
        <p className="mt-2 text-sm text-neutral-600">
          SKU: {product.sku ?? 'N/A'} ·{' '}
          {product.stockQuantity > 0
            ? `In stock (${product.stockQuantity} available)`
            : 'Out of stock'}
        </p>
        {product.description && (
          <p className="mt-6 text-neutral-700">{product.description}</p>
        )}
        <AddToCartButton
          productId={product.id}
          disabled={product.stockQuantity - product.reservedQuantity <= 0}
        />
      </div>
      <section className="mt-8 rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="text-lg font-semibold">
          Customer Reviews ({reviewData.stats.totalPublished} · Avg {reviewData.stats.averageRating}/5)
        </h2>
        {reviewData.reviews.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">No published reviews yet.</p>
        ) : (
          <ul className="mt-4 space-y-3 text-sm">
            {reviewData.reviews.map((r) => (
              <li key={r.id} className="border-t border-neutral-200 pt-3">
                <p className="font-semibold">
                  {r.rating}/5 — {r.title} <span className="font-normal text-neutral-500">by {r.authorName}</span>
                </p>
                <p className="mt-1 text-neutral-700">{r.body}</p>
                {r.merchantReply && (
                  <p className="mt-2 rounded bg-neutral-50 p-2 text-xs text-neutral-600">
                    Store reply: {r.merchantReply}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
