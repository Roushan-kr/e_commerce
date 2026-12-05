import { getServerSession, handleApiError } from '@/lib/auth';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    return NextResponse.json({
      user: session.user,
      merchantMembership: session.merchantMembership,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
