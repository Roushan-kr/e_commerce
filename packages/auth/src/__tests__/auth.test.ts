import path from 'node:path';
import { createDb, eq, merchants, users } from '@ecommerce/db';
import dotenv from 'dotenv';
import { describe, expect, it } from 'vitest';
import {
  AuthError,
  InMemoryRateLimiter,
  assertMerchantAccess,
  assertPlatformOwner,
  createSession,
  getSessionByToken,
  hashPassword,
  revokeSessionByToken,
  verifyPassword,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Password hashing & rate limiting', () => {
  it('hashes and verifies passwords with Argon2id', () => {
    const hash = hashPassword('StrongPass!123');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(verifyPassword('StrongPass!123', hash)).toBe(true);
    expect(verifyPassword('WrongPass!123', hash)).toBe(false);
  }, 15_000);

  it('enforces login rate limiting and resets on success', async () => {
    const limiter = new InMemoryRateLimiter(3, 60_000);
    expect((await limiter.consume('test-key')).allowed).toBe(true);
    expect((await limiter.consume('test-key')).allowed).toBe(true);
    expect((await limiter.consume('test-key')).allowed).toBe(true);
    expect((await limiter.consume('test-key')).allowed).toBe(false);

    await limiter.reset('test-key');
    expect((await limiter.consume('test-key')).allowed).toBe(true);
  });
});

describe('Sessions & RBAC enforcement', () => {
  const db = createDb(databaseUrl);

  it('creates, resolves, and revokes sessions securely', async () => {
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'admin@example.com'))
      .limit(1);
    expect(admin).toBeDefined();
    if (!admin) return;

    const { token, session } = await createSession(db, admin.id);
    expect(token).toBeTruthy();
    expect(session.tokenHash).not.toBe(token);

    const resolved = await getSessionByToken(db, token);
    expect(resolved?.user.email).toBe('admin@example.com');
    expect(resolved?.user.platformRole).toBe('PLATFORM_OWNER');

    await revokeSessionByToken(db, token);
    const afterRevoke = await getSessionByToken(db, token);
    expect(afterRevoke).toBeNull();
  });

  it('rejects unauthenticated and customer access to admin & merchant scopes', async () => {
    expect(() => assertPlatformOwner(null)).toThrowError(AuthError);
    expect(() => assertMerchantAccess(null)).toThrowError(AuthError);

    const [customer] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'customer@example.com'))
      .limit(1);
    expect(customer).toBeDefined();
    if (!customer) return;

    const { token } = await createSession(db, customer.id);
    const customerSession = await getSessionByToken(db, token);

    expect(() => assertPlatformOwner(customerSession)).toThrowError(/Platform owner/);
    expect(() => assertMerchantAccess(customerSession)).toThrowError(/Merchant access/);

    await revokeSessionByToken(db, token);
  });

  it('resolves merchant1 owner to merchant1 only and enforces status checks', async () => {
    const [owner1] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'owner1@merchant1.local'))
      .limit(1);
    const [m2] = await db
      .select()
      .from(merchants)
      .where(eq(merchants.slug, 'merchant2'))
      .limit(1);

    expect(owner1).toBeDefined();
    expect(m2).toBeDefined();
    if (!owner1 || !m2) return;

    const { token } = await createSession(db, owner1.id);
    const session = await getSessionByToken(db, token);

    const ctx = assertMerchantAccess(session);
    expect(ctx.membership.merchantSlug).toBe('merchant1');
    expect(ctx.membership.merchantId).not.toBe(m2.id);
    expect(() => assertPlatformOwner(session)).toThrowError(AuthError);

    // Simulate suspended and pending merchant checks
    expect(() =>
      assertMerchantAccess({
        ...session!,
        merchantMembership: { ...ctx.membership, merchantStatus: 'SUSPENDED' },
      }),
    ).toThrowError(/suspended/i);

    expect(() =>
      assertMerchantAccess({
        ...session!,
        merchantMembership: { ...ctx.membership, merchantStatus: 'UNDER_REVIEW' },
      }),
    ).toThrowError(/approved/i);

    await revokeSessionByToken(db, token);
  });
});
