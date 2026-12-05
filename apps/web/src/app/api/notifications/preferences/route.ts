import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { updateNotificationPreferences } from '@ecommerce/notifications';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const prefsSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  marketingEnabled: z.boolean().optional(),
});

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireApiCustomer();
    const body = await request.json().catch(() => null);
    const parsed = prefsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }
    const prefs = await updateNotificationPreferences(getDb(), session.user.id, parsed.data);
    return NextResponse.json({ preferences: prefs });
  } catch (err) {
    return handleApiError(err);
  }
}
