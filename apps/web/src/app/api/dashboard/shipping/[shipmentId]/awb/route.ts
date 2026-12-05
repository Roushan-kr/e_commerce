import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { assignShipmentAwb } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ shipmentId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { shipmentId } = await context.params;
    const shipment = await assignShipmentAwb(getDb(), {
      merchantId: membership.merchantId,
      shipmentId,
    });
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
