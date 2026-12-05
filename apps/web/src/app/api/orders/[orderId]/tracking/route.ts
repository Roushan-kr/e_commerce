import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { getOrderTrackingForCustomer } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { orderId } = await context.params;
    const identity = await getServerCartIdentity();
    const tracking = await getOrderTrackingForCustomer(getDb(), orderId, identity);
    return NextResponse.json({ tracking });
  } catch (err) {
    return handleApiError(err);
  }
}
