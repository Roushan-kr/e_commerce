import { randomBytes } from 'node:crypto';
import {
  type Database,
  type SupportTicket,
  type SupportTicketCategory,
  type SupportTicketPriority,
  type SupportTicketStatus,
  and,
  asc,
  desc,
  eq,
  supportMessages,
  supportStatusHistory,
  supportTickets,
} from '@ecommerce/db';

export class SupportError extends Error {
  constructor(
    public readonly code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'FORBIDDEN',
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'SupportError';
  }
}

export interface CreateSupportTicketInput {
  customerId?: string | null;
  customerEmail: string;
  orderId?: string | null;
  merchantId?: string | null;
  category: SupportTicketCategory;
  priority?: SupportTicketPriority;
  subject: string;
  description: string;
}

function generateTicketRef(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `TKT-${datePart}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function createSupportTicket(
  db: Database,
  input: CreateSupportTicketInput,
): Promise<SupportTicket> {
  return db.transaction(async (tx) => {
    const [ticket] = await tx
      .insert(supportTickets)
      .values({
        ticketReference: generateTicketRef(),
        customerId: input.customerId ?? null,
        customerEmail: input.customerEmail.trim().toLowerCase(),
        orderId: input.orderId ?? null,
        merchantId: input.merchantId ?? null,
        category: input.category,
        priority: input.priority ?? 'medium',
        subject: input.subject.trim(),
        description: input.description.trim(),
        status: 'open',
      })
      .returning();

    if (!ticket) throw new Error('Failed to create support ticket');

    await tx.insert(supportStatusHistory).values({
      ticketId: ticket.id,
      fromStatus: null,
      toStatus: 'open',
      changedByUserId: input.customerId ?? null,
      note: 'Ticket opened',
    });

    return ticket;
  });
}

export async function listCustomerTickets(db: Database, customerId: string) {
  return db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.customerId, customerId))
    .orderBy(desc(supportTickets.createdAt));
}

export async function listMerchantTickets(db: Database, merchantId: string) {
  return db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.merchantId, merchantId))
    .orderBy(desc(supportTickets.createdAt));
}

export async function listAdminTickets(db: Database) {
  return db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
}

export type TicketViewerRole =
  | { role: 'customer'; userId: string }
  | { role: 'merchant'; merchantId: string }
  | { role: 'admin'; userId: string };

export async function getTicketDetail(
  db: Database,
  ticketId: string,
  viewer: TicketViewerRole,
) {
  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.id, ticketId))
    .limit(1);

  if (!ticket) {
    throw new SupportError('NOT_FOUND', 404, 'Support ticket not found');
  }

  if (viewer.role === 'customer' && ticket.customerId !== viewer.userId) {
    throw new SupportError('FORBIDDEN', 403, 'You do not have access to this ticket');
  }
  if (viewer.role === 'merchant' && ticket.merchantId !== viewer.merchantId) {
    throw new SupportError('FORBIDDEN', 403, 'This ticket is not assigned to your store');
  }

  const allMessages = await db
    .select()
    .from(supportMessages)
    .where(eq(supportMessages.ticketId, ticket.id))
    .orderBy(asc(supportMessages.createdAt));

  // Internal staff notes must never be exposed to customers or merchants
  const messages =
    viewer.role === 'admin'
      ? allMessages
      : allMessages.filter((m) => m.visibility === 'public');

  const history = await db
    .select()
    .from(supportStatusHistory)
    .where(eq(supportStatusHistory.ticketId, ticket.id))
    .orderBy(asc(supportStatusHistory.createdAt));

  return { ticket, messages, history };
}

export async function addTicketMessage(
  db: Database,
  input: {
    ticketId: string;
    senderUserId: string;
    senderRole: 'customer' | 'merchant' | 'admin';
    visibility: 'public' | 'internal_note';
    body: string;
    merchantId?: string;
  },
) {
  if (input.visibility === 'internal_note' && input.senderRole !== 'admin') {
    throw new SupportError('FORBIDDEN', 403, 'Only platform staff can create internal notes');
  }

  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.id, input.ticketId))
    .limit(1);

  if (!ticket) throw new SupportError('NOT_FOUND', 404, 'Support ticket not found');

  if (input.senderRole === 'customer' && ticket.customerId !== input.senderUserId) {
    throw new SupportError('FORBIDDEN', 403, 'You do not have access to this ticket');
  }
  if (input.senderRole === 'merchant' && ticket.merchantId !== input.merchantId) {
    throw new SupportError('FORBIDDEN', 403, 'This ticket is not assigned to your store');
  }

  const [msg] = await db
    .insert(supportMessages)
    .values({
      ticketId: ticket.id,
      senderUserId: input.senderUserId,
      senderRole: input.senderRole,
      visibility: input.visibility,
      body: input.body.trim(),
    })
    .returning();

  await db
    .update(supportTickets)
    .set({ updatedAt: new Date() })
    .where(eq(supportTickets.id, ticket.id));

  return msg;
}

export async function transitionTicketStatus(
  db: Database,
  input: {
    ticketId: string;
    adminUserId: string;
    toStatus: SupportTicketStatus;
    merchantIdToShare?: string | null;
    note?: string;
  },
) {
  return db.transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.id, input.ticketId))
      .limit(1);

    if (!ticket) throw new SupportError('NOT_FOUND', 404, 'Support ticket not found');

    const resolvedAt =
      input.toStatus === 'resolved' || input.toStatus === 'closed'
        ? (ticket.resolvedAt ?? new Date())
        : ticket.resolvedAt;

    const [updated] = await tx
      .update(supportTickets)
      .set({
        status: input.toStatus,
        assignedAdminUserId: input.adminUserId,
        ...(input.merchantIdToShare !== undefined
          ? { merchantId: input.merchantIdToShare }
          : {}),
        resolvedAt,
        updatedAt: new Date(),
      })
      .where(eq(supportTickets.id, ticket.id))
      .returning();

    if (ticket.status !== input.toStatus) {
      await tx.insert(supportStatusHistory).values({
        ticketId: ticket.id,
        fromStatus: ticket.status,
        toStatus: input.toStatus,
        changedByUserId: input.adminUserId,
        note: input.note ?? null,
      });
    }

    return updated ?? ticket;
  });
}
