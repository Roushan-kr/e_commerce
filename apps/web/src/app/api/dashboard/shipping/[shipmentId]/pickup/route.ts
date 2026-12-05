import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { scheduleShipmentPickup } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ shipmentId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { shipmentId } = await context.params;
    const shipment = await scheduleShipmentPickup(getDb(), {
      merchantId: membership.merchantId,
      shipmentId,
    });
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
