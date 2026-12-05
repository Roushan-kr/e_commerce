import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { clearCart, getCartSummary } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const identity = await getServerCartIdentity();
    const summary = await getCartSummary(getDb(), identity);
    return NextResponse.json({ cart: summary });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const identity = await getServerCartIdentity();
    await clearCart(getDb(), identity);
    const summary = await getCartSummary(getDb(), identity);
    return NextResponse.json({ cart: summary });
  } catch (err) {
    return handleApiError(err);
  }
}
