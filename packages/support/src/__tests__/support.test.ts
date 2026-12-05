import path from 'node:path';
import { createDb, eq, merchants, users } from '@ecommerce/db';
import dotenv from 'dotenv';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  SupportError,
  addTicketMessage,
  createSupportTicket,
  getTicketDetail,
  transitionTicketStatus,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Customer Support, Grievances & Isolation', () => {
  const db = createDb(databaseUrl);
  let customerId: string;
  let adminId: string;
  let m1Id: string;
  let m2Id: string;

  beforeAll(async () => {
    const [cust] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'customer@example.com'))
      .limit(1);
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'admin@example.com'))
      .limit(1);
    const [m1] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant1')).limit(1);
    const [m2] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant2')).limit(1);
    if (!cust || !admin || !m1 || !m2) throw new Error('Seed data missing.');

    customerId = cust.id;
    adminId = admin.id;
    m1Id = m1.id;
    m2Id = m2.id;
  });

  it('isolates tickets, hides internal notes from customers/merchants, and records status history', async () => {
    const ticket = await createSupportTicket(db, {
      customerId,
      customerEmail: 'customer@example.com',
      category: 'order',
      priority: 'high',
      subject: 'Late delivery inquiry',
      description: 'My order has not arrived yet.',
    });

    // Share ticket with Merchant 1 via admin transition
    await transitionTicketStatus(db, {
      ticketId: ticket.id,
      adminUserId: adminId,
      toStatus: 'in_progress',
      merchantIdToShare: m1Id,
      note: 'Assigned to Merchant 1 for courier follow-up',
    });

    // Admin adds both public reply and internal note
    await addTicketMessage(db, {
      ticketId: ticket.id,
      senderUserId: adminId,
      senderRole: 'admin',
      visibility: 'public',
      body: 'We are checking with the merchant.',
    });
    await addTicketMessage(db, {
      ticketId: ticket.id,
      senderUserId: adminId,
      senderRole: 'admin',
      visibility: 'internal_note',
      body: 'INTERNAL: Merchant SLA warning',
    });

    // Customer cannot create internal_note
    await expect(
      addTicketMessage(db, {
        ticketId: ticket.id,
        senderUserId: customerId,
        senderRole: 'customer',
        visibility: 'internal_note',
        body: 'Should fail',
      }),
    ).rejects.toThrowError(SupportError);

    // Customer sees only public messages
    const custView = await getTicketDetail(db, ticket.id, { role: 'customer', userId: customerId });
    expect(custView.messages.length).toBe(1);
    expect(custView.messages[0]!.visibility).toBe('public');
    expect(custView.history.length).toBe(2);

    // Merchant 1 sees only public messages
    const m1View = await getTicketDetail(db, ticket.id, { role: 'merchant', merchantId: m1Id });
    expect(m1View.messages.length).toBe(1);

    // Merchant 2 is forbidden
    await expect(
      getTicketDetail(db, ticket.id, { role: 'merchant', merchantId: m2Id }),
    ).rejects.toThrowError(SupportError);

    // Admin sees both public and internal notes
    const adminView = await getTicketDetail(db, ticket.id, { role: 'admin', userId: adminId });
    expect(adminView.messages.length).toBe(2);
  });
});
