import {
  type Database,
  type Merchant,
  type MerchantRole,
  type PlatformRole,
  type Session,
  and,
  eq,
  isNull,
  merchantUsers,
  merchants,
  sessions,
  users,
} from '@ecommerce/db';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, randomBytes } from '@noble/hashes/utils';

export const SESSION_COOKIE_NAME = 'ec_session';
const DEFAULT_SESSION_TTL_DAYS = 7;

export interface MerchantMembership {
  merchantId: string;
  merchantSlug: string;
  merchantName: string;
  merchantStatus: Merchant['status'];
  role: MerchantRole;
}

export interface AuthenticatedSession {
  sessionId: string;
  expiresAt: Date;
  user: {
    id: string;
    email: string;
    name: string;
    platformRole: PlatformRole;
  };
  merchantMembership: MerchantMembership | null;
}

/**
 * Generates a cryptographically secure 256-bit session token.
 */
export function generateSessionToken(): string {
  return Buffer.from(randomBytes(32)).toString('base64url');
}

/**
 * Hashes a raw session token with SHA-256 before storing or querying in PostgreSQL.
 */
export function hashSessionToken(token: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(token)));
}

/**
 * Creates a new persisted session for a user and returns the raw token for cookie storage.
 */
export async function createSession(
  db: Database,
  userId: string,
  ttlDays: number = DEFAULT_SESSION_TTL_DAYS,
): Promise<{ token: string; session: Session }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  const [session] = await db
    .insert(sessions)
    .values({
      userId,
      tokenHash,
      expiresAt,
    })
    .returning();

  if (!session) {
    throw new Error('Failed to create session');
  }

  return { token, session };
}

/**
 * Resolves and validates a session token from PostgreSQL.
 * Returns null if missing, expired, revoked, or user is inactive.
 */
export async function getSessionByToken(
  db: Database,
  rawToken: string | null | undefined,
): Promise<AuthenticatedSession | null> {
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);

  const rows = await db
    .select({
      session: sessions,
      user: users,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)))
    .limit(1);

  const match = rows[0];
  if (!match) {
    return null;
  }

  if (!match.user.isActive || match.session.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  const membershipRows = await db
    .select({
      membership: merchantUsers,
      merchant: merchants,
    })
    .from(merchantUsers)
    .innerJoin(merchants, eq(merchantUsers.merchantId, merchants.id))
    .where(eq(merchantUsers.userId, match.user.id))
    .limit(1);

  const membershipMatch = membershipRows[0];

  return {
    sessionId: match.session.id,
    expiresAt: match.session.expiresAt,
    user: {
      id: match.user.id,
      email: match.user.email,
      name: match.user.name,
      platformRole: match.user.platformRole,
    },
    merchantMembership: membershipMatch
      ? {
          merchantId: membershipMatch.merchant.id,
          merchantSlug: membershipMatch.merchant.slug,
          merchantName: membershipMatch.merchant.name,
          merchantStatus: membershipMatch.merchant.status,
          role: membershipMatch.membership.role,
        }
      : null,
  };
}

/**
 * Revokes a session by its raw cookie token.
 */
export async function revokeSessionByToken(db: Database, rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
}

/**
 * Revokes all active sessions for a given user.
 */
export async function revokeAllUserSessions(db: Database, userId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

export function getSessionCookieOptions(expiresAt: Date, isProduction: boolean) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isProduction,
    path: '/',
    expires: expiresAt,
  };
}
