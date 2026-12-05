import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { eq, getDb, merchants } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const updateMerchantSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'APPROVED', 'SUSPENDED', 'REJECTED']),
  commissionBps: z.coerce.number().int().min(0).max(5000).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ merchantId: string }> },
) {
  try {
    await requireApiPlatformOwner();
    const { merchantId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateMerchantSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid merchant update payload' },
        { status: 400 },
      );
    }

    const db = getDb();
    const [updated] = await db
      .update(merchants)
      .set({
        status: parsed.data.status,
        ...(parsed.data.commissionBps !== undefined
          ? { commissionBps: parsed.data.commissionBps }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(merchants.id, merchantId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Merchant not found' }, { status: 404 });
    }

    return NextResponse.json({ merchant: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
