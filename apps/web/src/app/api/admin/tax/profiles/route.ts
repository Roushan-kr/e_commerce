import { getDb, merchantTaxProfiles, platformTaxProfiles } from '@ecommerce/db';
import {
  getMerchantTaxProfile,
  getPlatformTaxProfile,
  upsertMerchantTaxProfile,
  upsertPlatformTaxProfile,
} from '@ecommerce/tax';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';

const platformSchema = z.object({
  type: z.literal('platform'),
  legalName: z.string().min(2),
  gstin: z.string().min(15).max(15),
  pan: z.string().min(10).max(10),
  addressLine1: z.string().min(3),
  city: z.string().min(2),
  state: z.string().min(2),
  stateCode: z.string().min(2).max(2),
  postalCode: z.string().min(5).max(10),
  invoicePrefix: z.string().min(1).max(12),
  commissionSacCode: z.string().min(2).max(16).default('998599'),
  tcsRateBps: z.number().int().min(0).max(1000),
  tdsRateBps: z.number().int().min(0).max(1000),
  tdsThresholdPaise: z.number().int().min(0),
  commissionGstRateBps: z.number().int().min(0).max(2800),
  reason: z.string().optional(),
});

const merchantSchema = z.object({
  type: z.literal('merchant'),
  merchantId: z.string().uuid(),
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
  verificationStatus: z.enum(['unverified', 'verified', 'rejected']).optional(),
  reason: z.string().optional(),
});

export async function GET(request: Request) {
  try {
    const session = await requireApiPlatformOwner();
    const db = getDb();
    const url = new URL(request.url);
    const includeSensitive = url.searchParams.get('includeSensitive') === 'true';

    const platform = await getPlatformTaxProfile(db);
    const merchants = await db.select({ id: merchantTaxProfiles.merchantId }).from(merchantTaxProfiles);

    const merchantProfiles = await Promise.all(
      merchants.map((m) =>
        getMerchantTaxProfile(db, m.id, {
          actorUserId: session.user.id,
          includeSensitive,
        }),
      ),
    );

    return NextResponse.json({
      platform,
      merchants: merchantProfiles.filter(Boolean),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireApiPlatformOwner();
    const db = getDb();
    const body = await request.json();

    if (body?.type === 'platform') {
      const parsed = platformSchema.parse(body);
      const { type: _t, reason, ...input } = parsed;
      const updated = await upsertPlatformTaxProfile(
        db,
        input,
        session.user.id,
        reason ?? 'Admin platform tax profile update',
      );
      return NextResponse.json({ profile: updated });
    }

    const parsed = merchantSchema.parse(body);
    const { type: _t, merchantId, reason, ...input } = parsed;
    const updated = await upsertMerchantTaxProfile(
      db,
      { merchantId, ...input },
      session.user.id,
      reason ?? 'Admin merchant tax profile update',
    );
    return NextResponse.json({ profile: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
