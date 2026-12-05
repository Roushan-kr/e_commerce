import path from 'node:path';
import { createDb, eq, users } from '@ecommerce/db';
import dotenv from 'dotenv';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type EmailProviderAdapter,
  dispatchNotification,
  listUserNotifications,
  markNotificationRead,
  processNotificationOutbox,
  updateNotificationPreferences,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Notifications, Outbox, Preferences & Isolation', () => {
  const db = createDb(databaseUrl);
  let customerId: string;
  let adminId: string;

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
    if (!cust || !admin) throw new Error('Seed data missing.');
    customerId = cust.id;
    adminId = admin.id;
  });

  it('enforces idempotency, marketing consent, read/unread isolation, and outbox retries', async () => {
    await updateNotificationPreferences(db, customerId, {
      inAppEnabled: true,
      emailEnabled: true,
      marketingEnabled: false,
    });

    // Marketing blocked without consent
    const mktRes = await dispatchNotification(db, {
      userId: customerId,
      audience: 'customer',
      eventType: 'PROMO_BLAST',
      idempotencyKey: `mkt-${Date.now()}`,
      title: 'Sale!',
      body: '50% off',
      isMarketing: true,
    });
    expect(mktRes.created).toBe(false);

    const idem = `notif-${Date.now()}`;
    const first = await dispatchNotification(db, {
      userId: customerId,
      audience: 'customer',
      eventType: 'ORDER_CONFIRMED',
      idempotencyKey: idem,
      title: 'Order Confirmed',
      body: 'Your order is confirmed.',
      recipientEmail: 'customer@example.com',
    });
    expect(first.created).toBe(true);

    // Duplicate idempotencyKey ignored
    const dup = await dispatchNotification(db, {
      userId: customerId,
      audience: 'customer',
      eventType: 'ORDER_CONFIRMED',
      idempotencyKey: idem,
      title: 'Order Confirmed',
      body: 'Your order is confirmed.',
    });
    expect(dup.created).toBe(false);

    // Cross-user mark-as-read fails
    const crossRead = await markNotificationRead(db, first.notification!.id, adminId);
    expect(crossRead).toBeNull();

    const ownRead = await markNotificationRead(db, first.notification!.id, customerId);
    expect(ownRead?.isRead).toBe(true);

    const list = await listUserNotifications(db, customerId);
    expect(list.some((n) => n.id === first.notification!.id)).toBe(true);

    // Outbox failure + retry
    const failingAdapter: EmailProviderAdapter = {
      async sendEmail() {
        throw new Error('SMTP temporary error');
      },
    };
    const failRun = await processNotificationOutbox(db, failingAdapter);
    expect(failRun.failed).toBeGreaterThanOrEqual(1);

    const retryRun = await processNotificationOutbox(db);
    expect(retryRun.sent).toBeGreaterThanOrEqual(1);
  });
});
