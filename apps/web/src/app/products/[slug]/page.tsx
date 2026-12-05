import { AddToCartButton } from '@/components/add-to-cart-button';
import { StorefrontShell } from '@/components/layout/storefront-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { getServerCartIdentity } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getCartSummary } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { getProductReviewsAndStats } from '@ecommerce/reviews';
import {
  getMarketplaceProductBySlug,
  getMerchantProductBySlug,
  resolveTenantByHost,
} from '@ecommerce/tenancy';
import { ArrowLeft, Package, Star } from 'lucide-react';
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
  const [headerList, identity] = await Promise.all([headers(), getServerCartIdentity()]);
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host');
  const env = getEnv();
  const db = getDb();

  const [tenant, cart] = await Promise.all([
    resolveTenantByHost(host, db, env.ROOT_DOMAIN),
    getCartSummary(db, identity),
  ]);

  if (tenant.mode === 'not_found') {
    notFound();
  }

  let product: Awaited<ReturnType<typeof getMerchantProductBySlug>> = null;
  let merchantInfo: { name: string; brandPrimaryColor: string } | null = null;
  let isMerchantStorefront = false;

  if (tenant.mode === 'merchant') {
    product = await getMerchantProductBySlug(db, tenant.merchant.id, slug);
    merchantInfo = {
      name: tenant.merchant.name,
      brandPrimaryColor: tenant.merchant.brandPrimaryColor,
    };
    isMerchantStorefront = true;
  } else {
    const match = await getMarketplaceProductBySlug(db, slug);
    if (match) {
      product = match.product;
      merchantInfo = {
        name: match.merchant.name,
        brandPrimaryColor: match.merchant.brandPrimaryColor,
      };
    }
  }

  if (!product || !merchantInfo) {
    notFound();
  }

  const available = Math.max(0, product.stockQuantity - product.reservedQuantity);
  const hasDiscount =
    product.compareAtPricePaise != null && product.compareAtPricePaise > product.pricePaise;
  const reviewData = await getProductReviewsAndStats(db, product.id);

  return (
    <StorefrontShell
      brandName={isMerchantStorefront ? merchantInfo.name : env.APP_NAME}
      isMerchantStorefront={isMerchantStorefront}
      brandColor={isMerchantStorefront ? merchantInfo.brandPrimaryColor : undefined}
      cartCount={cart.itemCount}
    >
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {isMerchantStorefront ? merchantInfo.name : env.APP_NAME}
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="aspect-square w-full bg-muted/40">
              {product.images[0] ? (
                <img
                  src={product.images[0]}
                  alt={product.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
                  <Package className="h-16 w-16" />
                </div>
              )}
            </div>
          </Card>

          <div className="flex flex-col justify-center">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-block rounded-full px-3 py-1 text-xs font-medium text-white"
                style={{ backgroundColor: merchantInfo.brandPrimaryColor }}
              >
                Sold by {merchantInfo.name}
              </span>
              <Badge variant={available > 0 ? 'success' : 'secondary'}>
                {available > 0 ? `${available} in stock` : 'Out of stock'}
              </Badge>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              {product.title}
            </h1>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              SKU: {product.sku ?? 'N/A'}
            </p>

            <div className="mt-5 flex items-baseline gap-3">
              <span className="text-3xl font-bold tabular-nums">
                {formatInrFromPaise(product.pricePaise)}
              </span>
              {hasDiscount && (
                <span className="text-base text-muted-foreground line-through tabular-nums">
                  {formatInrFromPaise(product.compareAtPricePaise!)}
                </span>
              )}
            </div>

            {product.description && (
              <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>
            )}

            <AddToCartButton productId={product.id} disabled={available <= 0} />
          </div>
        </div>

        <section className="mt-12 border-t border-border pt-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              Customer Reviews ({reviewData.stats.totalPublished})
            </h2>
            {reviewData.stats.totalPublished > 0 && (
              <div className="flex items-center gap-1.5 text-sm font-medium">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <span>{reviewData.stats.averageRating.toFixed(1)} / 5</span>
              </div>
            )}
          </div>

          {reviewData.reviews.length === 0 ? (
            <p className="text-sm text-muted-foreground">No verified reviews yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {reviewData.reviews.map((r) => (
                <Card key={r.id}>
                  <CardContent className="p-5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{r.title}</span>
                      <Badge variant="outline">{r.rating} / 5 ★</Badge>
                    </div>
                    <p className="mt-2 text-muted-foreground">{r.body}</p>
                    {r.merchantReply && (
                      <div className="mt-3 rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground">
                        <strong className="text-foreground">Merchant reply:</strong>{' '}
                        {r.merchantReply}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      </main>
    </StorefrontShell>
  );
}
