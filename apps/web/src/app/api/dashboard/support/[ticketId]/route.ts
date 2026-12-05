import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { addTicketMessage, getTicketDetail } from '@ecommerce/support';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const msgSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ ticketId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { ticketId } = await context.params;
    const detail = await getTicketDetail(getDb(), ticketId, {
      role: 'merchant',
      merchantId: membership.merchantId,
    });
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ ticketId: string }> },
) {
  try {
    const { session, membership } = await requireApiMerchant();
    const { ticketId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = msgSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const message = await addTicketMessage(getDb(), {
      ticketId,
      senderUserId: session.user.id,
      senderRole: 'merchant',
      visibility: 'public',
      body: parsed.data.body,
      merchantId: membership.merchantId,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
