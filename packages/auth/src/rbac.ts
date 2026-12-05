import type { MerchantRole } from '@ecommerce/db';
import type { AuthenticatedSession, MerchantMembership } from './session';

export type AuthErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'MERCHANT_SUSPENDED'
  | 'MERCHANT_PENDING';

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * Enforces that the current session belongs to an authenticated PLATFORM_OWNER.
 */
export function assertPlatformOwner(
  session: AuthenticatedSession | null,
): AuthenticatedSession {
  if (!session) {
    throw new AuthError('UNAUTHORIZED', 401, 'Authentication required');
  }
  if (session.user.platformRole !== 'PLATFORM_OWNER') {
    throw new AuthError('FORBIDDEN', 403, 'Platform owner authorization required');
  }
  return session;
}

export interface MerchantAuthContext {
  session: AuthenticatedSession;
  membership: MerchantMembership;
}

/**
 * Enforces that the current session belongs to a merchant user (MERCHANT_OWNER or MERCHANT_STAFF).
 * By default, rejects SUSPENDED/REJECTED/TERMINATED merchants and non-APPROVED merchants.
 */
export function assertMerchantAccess(
  session: AuthenticatedSession | null,
  options?: {
    allowedRoles?: MerchantRole[];
    allowPending?: boolean;
  },
): MerchantAuthContext {
  if (!session) {
    throw new AuthError('UNAUTHORIZED', 401, 'Authentication required');
  }

  const membership = session.merchantMembership;
  if (!membership) {
    throw new AuthError('FORBIDDEN', 403, 'Merchant access required');
  }

  if (options?.allowedRoles && !options.allowedRoles.includes(membership.role)) {
    throw new AuthError('FORBIDDEN', 403, 'Insufficient merchant role permissions');
  }

  if (
    membership.merchantStatus === 'SUSPENDED' ||
    membership.merchantStatus === 'REJECTED' ||
    membership.merchantStatus === 'TERMINATED'
  ) {
    throw new AuthError(
      'MERCHANT_SUSPENDED',
      403,
      `Merchant account is ${membership.merchantStatus.toLowerCase()} and cannot manage or sell products`,
    );
  }

  if (!options?.allowPending && membership.merchantStatus !== 'APPROVED') {
    throw new AuthError(
      'MERCHANT_PENDING',
      403,
      'Merchant account must be approved before managing or publishing products',
    );
  }

  return { session, membership };
}
