import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { deletePickupAddress, setDefaultPickupAddress } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';

export async function PATCH(
  _request: NextRequest,
  context: { params: Promise<{ addressId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { addressId } = await context.params;
    const address = await setDefaultPickupAddress(getDb(), membership.merchantId, addressId);
    return NextResponse.json({ address });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ addressId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { addressId } = await context.params;
    const deleted = await deletePickupAddress(getDb(), membership.merchantId, addressId);
    return NextResponse.json({ address: deleted });
  } catch (err) {
    return handleApiError(err);
  }
}
