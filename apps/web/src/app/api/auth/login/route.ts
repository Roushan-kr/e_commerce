import {
  createSession,
  getSessionCookieOptions,
  loginRateLimiter,
  verifyPassword,
} from '@ecommerce/auth';
import {
  GUEST_CART_COOKIE_NAME,
  hashGuestCartToken,
  mergeGuestCartIntoCustomerCart,
} from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { eq, getDb, merchantUsers, users } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  scope: z.enum(['admin', 'merchant', 'customer']).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Valid email and password are required' },
        { status: 400 },
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
    const rateKey = `login:${clientIp}:${email}`;

    const rateResult = await loginRateLimiter.consume(rateKey);
    if (!rateResult.allowed) {
      return NextResponse.json(
        {
          error: 'RATE_LIMITED',
          message: `Too many login attempts. Retry in ${rateResult.retryAfterSeconds}s.`,
        },
        { status: 429 },
      );
    }

    const db = getDb();
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    if (!user || !user.isActive || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Invalid email or password' },
        { status: 401 },
      );
    }

    if (parsed.data.scope === 'admin' && user.platformRole !== 'PLATFORM_OWNER') {
      return NextResponse.json(
        { error: 'FORBIDDEN', message: 'Platform owner access required' },
        { status: 403 },
      );
    }

    if (parsed.data.scope === 'merchant') {
      const [membership] = await db
        .select()
        .from(merchantUsers)
        .where(eq(merchantUsers.userId, user.id))
        .limit(1);
      if (!membership) {
        return NextResponse.json(
          { error: 'FORBIDDEN', message: 'Merchant account access required' },
          { status: 403 },
        );
      }
    }

    await loginRateLimiter.reset(rateKey);
    const guestToken = request.cookies.get(GUEST_CART_COOKIE_NAME)?.value;
    if (guestToken) {
      await mergeGuestCartIntoCustomerCart(db, hashGuestCartToken(guestToken), user.id);
    }

    const { token, session } = await createSession(db, user.id);
    const env = getEnv();

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        platformRole: user.platformRole,
      },
    });

    const isHttps =
      request.headers.get('x-forwarded-proto') === 'https' ||
      request.nextUrl.protocol === 'https:' ||
      (env.NODE_ENV === 'production' && env.DEFAULT_STORE_PROTOCOL === 'https');
    const cookieOpts = getSessionCookieOptions(session.expiresAt, isHttps);
    response.cookies.set(cookieOpts.name, token, cookieOpts);
    if (guestToken) {
      response.cookies.set(GUEST_CART_COOKIE_NAME, '', { httpOnly: true, path: '/', maxAge: 0 });
    }
    return response;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Login failed' },
      { status: 500 },
    );
  }
}
