import { handleApiError, requireApiCustomer } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { createSupportTicket, listCustomerTickets } from '@ecommerce/support';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const createTicketSchema = z.object({
  orderId: z.string().uuid().optional(),
  category: z.enum([
    'order',
    'payment',
    'refund',
    'shipping',
    'product',
    'merchant',
    'account',
    'other',
  ]),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(4000),
});

export async function GET() {
  try {
    const session = await requireApiCustomer();
    const tickets = await listCustomerTickets(getDb(), session.user.id);
    return NextResponse.json({ tickets });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireApiCustomer();
    const body = await request.json().catch(() => null);
    const parsed = createTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid ticket' },
        { status: 400 },
      );
    }

    const ticket = await createSupportTicket(getDb(), {
      customerId: session.user.id,
      customerEmail: session.user.email,
      ...parsed.data,
    });
    return NextResponse.json({ ticket }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
