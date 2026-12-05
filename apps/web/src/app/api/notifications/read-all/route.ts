import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { markAllNotificationsRead } from '@ecommerce/notifications';
import { NextResponse } from 'next/server';

export async function POST() {
  try {
    const session = await requireApiCustomer();
    await markAllNotificationsRead(getDb(), session.user.id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
