import { getDb, sql } from '@ecommerce/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json(
      {
        status: 'ready',
        checks: {
          database: 'ok',
        },
        timestamp: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        status: 'not_ready',
        checks: {
          database: 'error',
        },
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
