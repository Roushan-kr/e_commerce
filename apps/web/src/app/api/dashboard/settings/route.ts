import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { eq, getDb, merchants } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  contactEmail: z.string().trim().toLowerCase().email().nullable().optional(),
  contactPhone: z.string().trim().max(20).nullable().optional(),
  brandPrimaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Must be a valid hex color'),
});

export async function PATCH(request: NextRequest) {
  try {
    const { membership } = await requireApiMerchant({
      allowedRoles: ['MERCHANT_OWNER'],
    });
    const body = await request.json().catch(() => null);
    const parsed = updateSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid settings payload',
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const [updated] = await db
      .update(merchants)
      .set({
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        contactEmail: parsed.data.contactEmail ?? null,
        contactPhone: parsed.data.contactPhone ?? null,
        brandPrimaryColor: parsed.data.brandPrimaryColor,
        updatedAt: new Date(),
      })
      .where(eq(merchants.id, membership.merchantId))
      .returning();

    return NextResponse.json({ merchant: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
