import { RESERVED_SUBDOMAINS, getEnv } from '@ecommerce/config';
import {
  type Database,
  type Merchant,
  type MerchantDomain,
  type Product,
  and,
  desc,
  eq,
  merchantDomains,
  merchants,
  products,
} from '@ecommerce/db';

export type TenantResolution =
  | { mode: 'marketplace'; hostname: string }
  | { mode: 'merchant'; hostname: string; merchant: Merchant; domain: MerchantDomain }
  | {
      mode: 'not_found';
      hostname: string;
      reason: 'MISSING_HOST' | 'RESERVED_HOST' | 'UNKNOWN_OR_UNAPPROVED';
    };

/**
 * Normalizes an HTTP Host header by stripping port, whitespace, and trailing dots.
 */
export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return '';
  const first = rawHost.split(',')[0]?.trim() ?? '';
  const withoutPort = first.replace(/:\d+$/, '');
  return withoutPort.replace(/\.$/, '').toLowerCase();
}

/**
 * Checks whether a hostname is a reserved platform subdomain (e.g. admin.*, api.*).
 */
export function isReservedSubdomain(hostname: string, rootHostname: string): boolean {
  const suffix = `.${rootHostname}`;
  if (!hostname.endsWith(suffix)) {
    return false;
  }
  const sub = hostname.slice(0, -suffix.length);
  return RESERVED_SUBDOMAINS.has(sub);
}

/**
 * Resolves the active tenant strictly from the server-observed request hostname.
 * Never trusts client-provided merchant IDs or slugs.
 */
export async function resolveTenantByHost(
  rawHost: string | null | undefined,
  db: Database,
  rootDomainOverride?: string,
): Promise<TenantResolution> {
  const hostname = normalizeHostname(rawHost);
  if (!hostname) {
    return { mode: 'not_found', hostname: '', reason: 'MISSING_HOST' };
  }

  const rootHostname = normalizeHostname(rootDomainOverride ?? getEnv().ROOT_DOMAIN);

  if (hostname === rootHostname || hostname === `www.${rootHostname}`) {
    return { mode: 'marketplace', hostname };
  }

  if (isReservedSubdomain(hostname, rootHostname)) {
    return { mode: 'not_found', hostname, reason: 'RESERVED_HOST' };
  }

  const rows = await db
    .select({
      merchant: merchants,
      domain: merchantDomains,
    })
    .from(merchantDomains)
    .innerJoin(merchants, eq(merchantDomains.merchantId, merchants.id))
    .where(
      and(
        eq(merchantDomains.hostname, hostname),
        eq(merchantDomains.isVerified, true),
        eq(merchants.status, 'APPROVED'),
      ),
    )
    .limit(1);

  const match = rows[0];
  if (!match) {
    return { mode: 'not_found', hostname, reason: 'UNKNOWN_OR_UNAPPROVED' };
  }

  return {
    mode: 'merchant',
    hostname,
    merchant: match.merchant,
    domain: match.domain,
  };
}

/**
 * Returns active products strictly scoped to the given merchantId.
 */
export async function getMerchantProducts(db: Database, merchantId: string): Promise<Product[]> {
  return db
    .select()
    .from(products)
    .where(and(eq(products.merchantId, merchantId), eq(products.status, 'active')))
    .orderBy(desc(products.createdAt));
}

/**
 * Returns a single active product only if it belongs to the given merchantId.
 */
export async function getMerchantProductBySlug(
  db: Database,
  merchantId: string,
  slug: string,
): Promise<Product | null> {
  const rows = await db
    .select()
    .from(products)
    .where(
      and(
        eq(products.merchantId, merchantId),
        eq(products.slug, slug),
        eq(products.status, 'active'),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}

export interface MarketplaceProductRow {
  product: Product;
  merchant: Pick<Merchant, 'id' | 'name' | 'slug' | 'brandPrimaryColor'>;
}

/**
 * Returns active products from all APPROVED merchants for the central marketplace.
 */
export async function getMarketplaceProducts(db: Database): Promise<MarketplaceProductRow[]> {
  return db
    .select({
      product: products,
      merchant: {
        id: merchants.id,
        name: merchants.name,
        slug: merchants.slug,
        brandPrimaryColor: merchants.brandPrimaryColor,
      },
    })
    .from(products)
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .where(and(eq(merchants.status, 'APPROVED'), eq(products.status, 'active')))
    .orderBy(desc(products.createdAt));
}

/**
 * Returns a single active product on the central marketplace only if its merchant is APPROVED.
 */
export async function getMarketplaceProductBySlug(
  db: Database,
  slug: string,
): Promise<MarketplaceProductRow | null> {
  const rows = await db
    .select({
      product: products,
      merchant: {
        id: merchants.id,
        name: merchants.name,
        slug: merchants.slug,
        brandPrimaryColor: merchants.brandPrimaryColor,
      },
    })
    .from(products)
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .where(
      and(
        eq(products.slug, slug),
        eq(products.status, 'active'),
        eq(merchants.status, 'APPROVED'),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}
