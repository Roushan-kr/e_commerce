import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listAllReviewsForAdmin } from '@ecommerce/reviews';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireApiPlatformOwner();
    const reviews = await listAllReviewsForAdmin(getDb());
    return NextResponse.json({ reviews });
  } catch (err) {
    return handleApiError(err);
  }
}
