import { asc, getDb, taxClassifications } from '@ecommerce/db';
import { upsertTaxClassification } from '@ecommerce/tax';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';

const classificationSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(100),
  hsnSacCode: z.string().min(2).max(16),
  gstRateBps: z.number().int().min(0).max(2800),
  isExempt: z.boolean().default(false),
  isZeroRated: z.boolean().default(false),
  pricingMode: z.enum(['exclusive', 'inclusive']).default('exclusive'),
  reason: z.string().optional(),
});

export async function GET() {
  try {
    await requireApiPlatformOwner();
    const db = getDb();
    const rows = await db
      .select()
      .from(taxClassifications)
      .orderBy(asc(taxClassifications.code));
    return NextResponse.json({ classifications: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiPlatformOwner();
    const db = getDb();
    const parsed = classificationSchema.parse(await request.json());
    const { reason, ...input } = parsed;
    const classification = await upsertTaxClassification(
      db,
      input,
      session.user.id,
      reason ?? 'Admin tax classification update',
    );
    return NextResponse.json({ classification }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
