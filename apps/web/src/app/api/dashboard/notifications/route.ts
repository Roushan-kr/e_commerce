import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantNotifications } from '@ecommerce/notifications';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { membership } = await requireApiMerchant();
    const list = await listMerchantNotifications(getDb(), membership.merchantId);
    return NextResponse.json({ notifications: list });
  } catch (err) {
    return handleApiError(err);
  }
}
