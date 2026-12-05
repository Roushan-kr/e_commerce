import { getDb } from '@ecommerce/db';
import { getMerchantTaxProfile, upsertMerchantTaxProfile } from '@ecommerce/tax';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireApiMerchant } from '@/lib/auth';

const merchantProfileUpdateSchema = z.object({
  legalBusinessName: z.string().min(2),
  gstin: z.string().min(15).max(15).optional().nullable(),
  pan: z.string().min(10).max(10).optional().nullable(),
  addressLine1: z.string().min(3),
  city: z.string().min(2),
  state: z.string().min(2),
  stateCode: z.string().min(2).max(2),
  postalCode: z.string().min(5).max(10),
  registrationType: z.enum(['regular', 'composition', 'unregistered']),
  gstRegistrationStatus: z.enum(['active', 'inactive', 'pending']),
  invoicePrefix: z.string().min(1).max(12),
  reason: z.string().optional(),
});

export async function GET() {
  try {
    const ctx = await requireApiMerchant();
    const db = getDb();
    const profile = await getMerchantTaxProfile(
      db,
      ctx.session.merchantMembership!.merchantId,
      {
        actorUserId: ctx.session.user.id,
        includeSensitive: false,
      },
    );
    return NextResponse.json({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const ctx = await requireApiMerchant();
    const db = getDb();
    const parsed = merchantProfileUpdateSchema.parse(await request.json());
    const { reason, ...input } = parsed;
    const profile = await upsertMerchantTaxProfile(
      db,
      { merchantId: ctx.session.merchantMembership!.merchantId, ...input },
      ctx.session.user.id,
      reason ?? 'Merchant tax profile update',
    );
    return NextResponse.json({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}
