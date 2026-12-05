import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { getCustomerOrders } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const identity = await getServerCartIdentity();
    const list = await getCustomerOrders(getDb(), identity);
    return NextResponse.json({ orders: list });
  } catch (err) {
    return handleApiError(err);
  }
}
