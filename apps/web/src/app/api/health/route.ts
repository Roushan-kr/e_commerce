import { getDb, sql } from '@ecommerce/db';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ status: 'ok', database: 'connected' });
  } catch {
    return NextResponse.json(
      { status: 'error', error: 'INTERNAL_ERROR' },
      { status: 500 },
    );
  }
}
