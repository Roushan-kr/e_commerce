import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { getCustomerOrderById } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { orderId } = await context.params;
    const identity = await getServerCartIdentity();
    const detail = await getCustomerOrderById(getDb(), orderId, identity);
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}
