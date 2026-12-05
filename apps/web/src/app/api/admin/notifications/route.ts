import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listAdminNotificationsAndOutbox } from '@ecommerce/notifications';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireApiPlatformOwner();
    const data = await listAdminNotificationsAndOutbox(getDb());
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
