import { getServerSession, handleApiError } from '@/lib/auth';
import {
  GUEST_CART_COOKIE_NAME,
  addCartItem,
  generateGuestCartToken,
  hashGuestCartToken,
} from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const addItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(100),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = addItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid cart item payload',
        },
        { status: 400 },
      );
    }

    const session = await getServerSession();
    let newGuestToken: string | null = null;
    let identity: { customerId?: string; guestTokenHash?: string };

    if (session) {
      identity = { customerId: session.user.id };
    } else {
      const existingToken = request.cookies.get(GUEST_CART_COOKIE_NAME)?.value;
      const rawToken = existingToken ?? generateGuestCartToken();
      if (!existingToken) {
        newGuestToken = rawToken;
      }
      identity = { guestTokenHash: hashGuestCartToken(rawToken) };
    }

    const summary = await addCartItem(
      getDb(),
      identity,
      parsed.data.productId,
      parsed.data.quantity,
    );

    const response = NextResponse.json({ cart: summary }, { status: 201 });
    if (newGuestToken) {
      const env = getEnv();
      const isHttps =
        request.headers.get('x-forwarded-proto') === 'https' ||
        request.nextUrl.protocol === 'https:' ||
        (env.NODE_ENV === 'production' && env.DEFAULT_STORE_PROTOCOL === 'https');
      response.cookies.set(GUEST_CART_COOKIE_NAME, newGuestToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: 14 * 24 * 60 * 60,
      });
    }
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
