import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listUserNotifications } from '@ecommerce/notifications';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await requireApiCustomer();
    const list = await listUserNotifications(getDb(), session.user.id);
    return NextResponse.json({ notifications: list });
  } catch (err) {
    return handleApiError(err);
  }
}
