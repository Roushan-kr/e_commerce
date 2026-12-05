import {
  AuthError,
  type AuthenticatedSession,
  type MerchantAuthContext,
  SESSION_COOKIE_NAME,
  assertMerchantAccess,
  assertPlatformOwner,
  getSessionByToken,
} from '@ecommerce/auth';
import {
  type CartIdentity,
  CommerceError,
  GUEST_CART_COOKIE_NAME,
  hashGuestCartToken,
} from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { LedgerError } from '@ecommerce/ledger';
import { PaymentError } from '@ecommerce/payments';
import { PromotionError } from '@ecommerce/promotions';
import { ReviewError } from '@ecommerce/reviews';
import { ShippingError } from '@ecommerce/shipping';
import { SupportError } from '@ecommerce/support';
import { TaxError } from '@ecommerce/tax';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';

export async function getServerSession(): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return getSessionByToken(getDb(), token);
}

export async function requireAdminPage(): Promise<AuthenticatedSession> {
  const session = await getServerSession();
  if (!session || session.user.platformRole !== 'PLATFORM_OWNER') {
    redirect('/admin/login');
  }
  return session;
}

export async function requireMerchantPage(): Promise<MerchantAuthContext> {
  const session = await getServerSession();
  if (!session || !session.merchantMembership) {
    redirect('/dashboard/login');
  }
  return assertMerchantAccess(session, { allowPending: true });
}

export async function requireApiPlatformOwner(): Promise<AuthenticatedSession> {
  const session = await getServerSession();
  return assertPlatformOwner(session);
}

export async function requireApiMerchant(options?: {
  allowPending?: boolean;
  allowedRoles?: ('MERCHANT_OWNER' | 'MERCHANT_STAFF')[];
}): Promise<MerchantAuthContext> {
  const session = await getServerSession();
  return assertMerchantAccess(session, options);
}

export async function getServerCartIdentity(): Promise<CartIdentity> {
  const session = await getServerSession();
  if (session) {
    return { customerId: session.user.id };
  }
  const cookieStore = await cookies();
  const rawGuest = cookieStore.get(GUEST_CART_COOKIE_NAME)?.value;
  if (rawGuest) {
    return { guestTokenHash: hashGuestCartToken(rawGuest) };
  }
  return {};
}

export async function requireApiCustomer(): Promise<AuthenticatedSession> {
  const session = await getServerSession();
  if (!session) {
    throw new AuthError('UNAUTHORIZED', 401, 'Authentication required');
  }
  return session;
}

export function handleApiError(err: unknown): NextResponse {
  if (
    err instanceof AuthError ||
    err instanceof CommerceError ||
    err instanceof PaymentError ||
    err instanceof ShippingError ||
    err instanceof PromotionError ||
    err instanceof ReviewError ||
    err instanceof SupportError ||
    err instanceof TaxError
  ) {
    return NextResponse.json(
      { error: err.code, message: err.message },
      { status: err.statusCode },
    );
  }
  if (err instanceof LedgerError) {
    return NextResponse.json(
      { error: err.code, message: err.message },
      { status: 400 },
    );
  }
  console.error('Unhandled API error:', err);
  return NextResponse.json(
    { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    { status: 500 },
  );
}
