import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import {
  addTicketMessage,
  getTicketDetail,
  transitionTicketStatus,
} from '@ecommerce/support';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const msgSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  visibility: z.enum(['public', 'internal_note']).default('public'),
});

const statusSchema = z.object({
  status: z.enum(['open', 'in_progress', 'waiting_for_customer', 'resolved', 'closed']),
  merchantIdToShare: z.string().uuid().nullable().optional(),
  note: z.string().max(500).optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ ticketId: string }> },
) {
  try {
    const session = await requireApiPlatformOwner();
    const { ticketId } = await context.params;
    const detail = await getTicketDetail(getDb(), ticketId, {
      role: 'admin',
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
    const session = await requireApiPlatformOwner();
    const { ticketId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = msgSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const message = await addTicketMessage(getDb(), {
      ticketId,
      senderUserId: session.user.id,
      senderRole: 'admin',
      visibility: parsed.data.visibility,
      body: parsed.data.body,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ ticketId: string }> },
) {
  try {
    const session = await requireApiPlatformOwner();
    const { ticketId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const ticket = await transitionTicketStatus(getDb(), {
      ticketId,
      adminUserId: session.user.id,
      toStatus: parsed.data.status,
      merchantIdToShare: parsed.data.merchantIdToShare,
      note: parsed.data.note,
    });
    return NextResponse.json({ ticket });
  } catch (err) {
    return handleApiError(err);
  }
}
