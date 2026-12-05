import path from 'node:path';
import dotenv from 'dotenv';
import { createDb, eq, merchants } from '@ecommerce/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  getMarketplaceProducts,
  getMerchantProductBySlug,
  getMerchantProducts,
  resolveTenantByHost,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Multi-tenant hostname resolution & isolation', () => {
  const db = createDb(databaseUrl);

  beforeAll(async () => {
    // Ensure seed data exists before running assertions
    const existing = await db.select().from(merchants).where(eq(merchants.slug, 'merchant1'));
    if (existing.length === 0) {
      throw new Error('Seed data missing: run `pnpm db:seed` before running tenancy tests.');
    }
  });

  afterAll(async () => {
    // Allow process to exit cleanly
  });

  it('resolves root domain and www to marketplace mode', async () => {
    const rootRes = await resolveTenantByHost('localhost:3000', db, 'localhost:3000');
    expect(rootRes.mode).toBe('marketplace');

    const wwwRes = await resolveTenantByHost('www.localhost:3000', db, 'localhost:3000');
    expect(wwwRes.mode).toBe('marketplace');
  });

  it('rejects reserved subdomains', async () => {
    const adminRes = await resolveTenantByHost('admin.localhost:3000', db, 'localhost:3000');
    expect(adminRes).toEqual({
      mode: 'not_found',
      hostname: 'admin.localhost',
      reason: 'RESERVED_HOST',
    });

    const apiRes = await resolveTenantByHost('api.localhost:3000', db, 'localhost:3000');
    expect(apiRes.mode).toBe('not_found');
  });

  it('rejects unapproved merchants even if their domain is verified', async () => {
    const res = await resolveTenantByHost('pendingstore.localhost:3000', db, 'localhost:3000');
    expect(res).toEqual({
      mode: 'not_found',
      hostname: 'pendingstore.localhost',
      reason: 'UNKNOWN_OR_UNAPPROVED',
    });
  });

  it('resolves merchant1 and merchant2 to distinct tenants with isolated products', async () => {
    const m1 = await resolveTenantByHost('merchant1.localhost:3000', db, 'localhost:3000');
    const m2 = await resolveTenantByHost('merchant2.localhost:3000', db, 'localhost:3000');

    expect(m1.mode).toBe('merchant');
    expect(m2.mode).toBe('merchant');
    if (m1.mode !== 'merchant' || m2.mode !== 'merchant') return;

    expect(m1.merchant.slug).toBe('merchant1');
    expect(m2.merchant.slug).toBe('merchant2');
    expect(m1.merchant.id).not.toBe(m2.merchant.id);

    const m1Products = await getMerchantProducts(db, m1.merchant.id);
    const m2Products = await getMerchantProducts(db, m2.merchant.id);

    expect(m1Products.length).toBeGreaterThan(0);
    expect(m2Products.length).toBeGreaterThan(0);
    expect(m1Products.every((p) => p.merchantId === m1.merchant.id)).toBe(true);
    expect(m2Products.every((p) => p.merchantId === m2.merchant.id)).toBe(true);

    // Cross-tenant slug lookup must return null
    const crossTenantAttempt = await getMerchantProductBySlug(
      db,
      m1.merchant.id,
      m2Products[0]!.slug,
    );
    expect(crossTenantAttempt).toBeNull();
  });

  it('excludes unapproved merchant products from the central marketplace', async () => {
    const allMarketplace = await getMarketplaceProducts(db);
    const slugs = new Set(allMarketplace.map((row) => row.merchant.slug));
    expect(slugs.has('merchant1')).toBe(true);
    expect(slugs.has('merchant2')).toBe(true);
    expect(slugs.has('pendingstore')).toBe(false);
  });
});
