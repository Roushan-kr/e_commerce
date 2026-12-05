import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listAdminTickets } from '@ecommerce/support';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireApiPlatformOwner();
    const tickets = await listAdminTickets(getDb());
    return NextResponse.json({ tickets });
  } catch (err) {
    return handleApiError(err);
  }
}
