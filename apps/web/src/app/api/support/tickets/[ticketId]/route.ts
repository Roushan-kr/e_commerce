import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { addTicketMessage, getTicketDetail } from '@ecommerce/support';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const messageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ ticketId: string }> },
) {
  try {
    const session = await requireApiCustomer();
    const { ticketId } = await context.params;
    const detail = await getTicketDetail(getDb(), ticketId, {
      role: 'customer',
      userId: session.user.id,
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
    const session = await requireApiCustomer();
    const { ticketId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = messageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const message = await addTicketMessage(getDb(), {
      ticketId,
      senderUserId: session.user.id,
      senderRole: 'customer',
      visibility: 'public',
      body: parsed.data.body,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
