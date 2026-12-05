import { StorefrontShell } from '@/components/layout/storefront-shell';
import {
  type CatalogProductItem,
  MarketplaceCatalog,
} from '@/components/storefront/marketplace-catalog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getServerCartIdentity } from '@/lib/auth';
import { getCartSummary } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import {
  getMarketplaceProducts,
  getMerchantProducts,
  resolveTenantByHost,
} from '@ecommerce/tenancy';
import { ArrowRight, ShieldCheck, Store, Truck } from 'lucide-react';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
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

  if (tenant.mode === 'merchant') {
    const items = await getMerchantProducts(db, tenant.merchant.id);
    const catalogItems: CatalogProductItem[] = items.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      description: p.description,
      pricePaise: p.pricePaise,
      compareAtPricePaise: p.compareAtPricePaise,
      availableStock: Math.max(0, p.stockQuantity - p.reservedQuantity),
      image: p.images[0] ?? null,
    }));

    return (
      <StorefrontShell
        brandName={tenant.merchant.name}
        isMerchantStorefront
        brandColor={tenant.merchant.brandPrimaryColor}
        cartCount={cart.itemCount}
      >
        <section
          className="border-b border-border text-white"
          style={{ backgroundColor: tenant.merchant.brandPrimaryColor }}
        >
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <Badge className="mb-3 bg-white/15 text-white hover:bg-white/20">
              Verified Merchant Storefront
            </Badge>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {tenant.merchant.name}
            </h1>
            {tenant.merchant.description && (
              <p className="mt-2 max-w-2xl text-sm text-white/90 sm:text-base">
                {tenant.merchant.description}
              </p>
            )}
            <p className="mt-4 text-xs text-white/75">
              {tenant.hostname}
              {tenant.merchant.contactEmail ? ` · ${tenant.merchant.contactEmail}` : ''}
            </p>
          </div>
        </section>

        <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold tracking-tight">
              Store Catalogue ({catalogItems.length})
            </h2>
          </div>
          <MarketplaceCatalog items={catalogItems} />
        </main>
      </StorefrontShell>
    );
  }

  const marketplaceItems = await getMarketplaceProducts(db);
  const catalogItems: CatalogProductItem[] = marketplaceItems.map(({ product, merchant }) => ({
    id: product.id,
    title: product.title,
    slug: product.slug,
    description: product.description,
    pricePaise: product.pricePaise,
    compareAtPricePaise: product.compareAtPricePaise,
    availableStock: Math.max(0, product.stockQuantity - product.reservedQuantity),
    image: product.images[0] ?? null,
    merchant,
  }));

  return (
    <StorefrontShell brandName={env.APP_NAME} cartCount={cart.itemCount}>
      <section className="border-b border-blue-100 bg-gradient-to-br from-blue-50/90 via-card to-blue-50/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="max-w-2xl">
            <Badge variant="info" className="mb-4">
              Multi-Vendor Marketplace
            </Badge>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Discover verified independent brands in one checkout.
            </h1>
            <p className="mt-3 text-base text-muted-foreground">
              Shop across approved merchant storefronts with unified cart, transparent pricing, and
              per-merchant shipment tracking.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild>
                <a href="#catalog">
                  Browse Products
                  <ArrowRight className="h-4 w-4" />
                </a>
              </Button>
              <Button variant="outline" asChild className="border-blue-200 bg-card/80 hover:bg-blue-50/60">
                <Link href="/dashboard/login">Merchant Dashboard</Link>
              </Button>
            </div>
          </div>

          <div className="mt-10 grid gap-4 border-t border-blue-100 pt-8 text-sm sm:grid-cols-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-primary">
                <Store className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium">Verified Merchants</p>
                <p className="text-xs text-muted-foreground">Approved sellers with own storefronts</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-primary">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium">Protected Payments</p>
                <p className="text-xs text-muted-foreground">Atomic inventory &amp; auditable ledger</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-primary">
                <Truck className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium">Live Suborder Tracking</p>
                <p className="text-xs text-muted-foreground">Independent tracking per merchant</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main id="catalog" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight">
            Marketplace Catalogue ({catalogItems.length})
          </h2>
        </div>
        <MarketplaceCatalog items={catalogItems} showMerchantFilter />
      </main>
    </StorefrontShell>
  );
}
