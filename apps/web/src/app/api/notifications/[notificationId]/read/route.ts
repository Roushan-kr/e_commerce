import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { markNotificationRead } from '@ecommerce/notifications';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ notificationId: string }> },
) {
  try {
    const session = await requireApiCustomer();
    const { notificationId } = await context.params;
    const updated = await markNotificationRead(getDb(), notificationId, session.user.id);
    if (!updated) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Notification not found' }, { status: 404 });
    }
    return NextResponse.json({ notification: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
