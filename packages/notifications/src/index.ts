import {
  type Database,
  type Notification,
  and,
  desc,
  eq,
  lt,
  notificationOutbox,
  notificationPreferences,
  notifications,
} from '@ecommerce/db';

export interface EmailProviderAdapter {
  sendEmail(input: { to: string; subject: string; body: string }): Promise<void>;
}

export class MockEmailProviderAdapter implements EmailProviderAdapter {
  async sendEmail(_input: { to: string; subject: string; body: string }): Promise<void> {
    // Local mock email adapter succeeds without external credentials
  }
}

export interface DispatchNotificationInput {
  userId?: string | null;
  merchantId?: string | null;
  audience: 'customer' | 'merchant' | 'admin';
  eventType: string;
  idempotencyKey: string;
  title: string;
  body: string;
  recipientEmail?: string | null;
  isMarketing?: boolean;
  metadata?: Record<string, unknown>;
}

/**
 * Dispatches a notification idempotently using an outbox pattern.
 * Respects per-user preferences and blocks marketing notifications without consent.
 */
export async function dispatchNotification(
  db: Database,
  input: DispatchNotificationInput,
): Promise<{ created: boolean; notification: Notification | null }> {
  if (input.userId) {
    const [prefs] = await db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, input.userId))
      .limit(1);

    if (input.isMarketing && !prefs?.marketingEnabled) {
      return { created: false, notification: null };
    }
    if (prefs && !prefs.inAppEnabled && !prefs.emailEnabled) {
      return { created: false, notification: null };
    }
  } else if (input.isMarketing) {
    return { created: false, notification: null };
  }

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(notifications)
      .values({
        userId: input.userId ?? null,
        merchantId: input.merchantId ?? null,
        audience: input.audience,
        eventType: input.eventType,
        idempotencyKey: input.idempotencyKey,
        title: input.title,
        body: input.body,
        metadata: input.metadata ?? {},
      })
      .onConflictDoNothing({ target: notifications.idempotencyKey })
      .returning();

    if (inserted.length === 0) {
      return { created: false, notification: null };
    }

    const notif = inserted[0]!;
    await tx.insert(notificationOutbox).values({
      notificationId: notif.id,
      channel: 'in_app',
      status: 'sent',
      attempts: 1,
      sentAt: new Date(),
    });

    if (input.recipientEmail) {
      await tx.insert(notificationOutbox).values({
        notificationId: notif.id,
        channel: 'email',
        recipientEmail: input.recipientEmail,
        status: 'pending',
        attempts: 0,
      });
    }

    return { created: true, notification: notif };
  });
}

/**
 * Processes pending/retryable outbox deliveries using the provided EmailProviderAdapter.
 */
export async function processNotificationOutbox(
  db: Database,
  adapter: EmailProviderAdapter = new MockEmailProviderAdapter(),
  maxAttempts = 5,
): Promise<{ sent: number; failed: number }> {
  const pendingRows = await db
    .select({
      outbox: notificationOutbox,
      notification: notifications,
    })
    .from(notificationOutbox)
    .innerJoin(notifications, eq(notificationOutbox.notificationId, notifications.id))
    .where(and(eq(notificationOutbox.channel, 'email'), lt(notificationOutbox.attempts, maxAttempts)));

  let sent = 0;
  let failed = 0;

  for (const row of pendingRows) {
    if (row.outbox.status === 'sent' || !row.outbox.recipientEmail) continue;

    try {
      await adapter.sendEmail({
        to: row.outbox.recipientEmail,
        subject: row.notification.title,
        body: row.notification.body,
      });

      await db
        .update(notificationOutbox)
        .set({
          status: 'sent',
          attempts: row.outbox.attempts + 1,
          sentAt: new Date(),
          lastError: null,
        })
        .where(eq(notificationOutbox.id, row.outbox.id));
      sent += 1;
    } catch (err) {
      await db
        .update(notificationOutbox)
        .set({
          status: 'failed',
          attempts: row.outbox.attempts + 1,
          lastError: err instanceof Error ? err.message : 'Delivery error',
          nextRetryAt: new Date(Date.now() + 60_000),
        })
        .where(eq(notificationOutbox.id, row.outbox.id));
      failed += 1;
    }
  }

  return { sent, failed };
}

export async function listUserNotifications(db: Database, userId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt));
}

export async function listMerchantNotifications(db: Database, merchantId: string) {
  return db
    .select()
    .from(notifications)
    .where(and(eq(notifications.merchantId, merchantId), eq(notifications.audience, 'merchant')))
    .orderBy(desc(notifications.createdAt));
}

export async function listAdminNotificationsAndOutbox(db: Database) {
  const recent = await db
    .select()
    .from(notifications)
    .orderBy(desc(notifications.createdAt))
    .limit(50);
  const outbox = await db
    .select()
    .from(notificationOutbox)
    .orderBy(desc(notificationOutbox.createdAt))
    .limit(50);
  return { notifications: recent, outbox };
}

export async function markNotificationRead(
  db: Database,
  notificationId: string,
  userId: string,
): Promise<Notification | null> {
  const [updated] = await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
    .returning();
  return updated ?? null;
}

export async function markAllNotificationsRead(db: Database, userId: string): Promise<void> {
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
}

export async function updateNotificationPreferences(
  db: Database,
  userId: string,
  prefs: { inAppEnabled?: boolean; emailEnabled?: boolean; marketingEnabled?: boolean },
) {
  const [existing] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId))
    .limit(1);

  if (!existing) {
    const [created] = await db
      .insert(notificationPreferences)
      .values({
        userId,
        inAppEnabled: prefs.inAppEnabled ?? true,
        emailEnabled: prefs.emailEnabled ?? true,
        marketingEnabled: prefs.marketingEnabled ?? false,
      })
      .returning();
    return created;
  }

  const [updated] = await db
    .update(notificationPreferences)
    .set({
      ...(prefs.inAppEnabled !== undefined ? { inAppEnabled: prefs.inAppEnabled } : {}),
      ...(prefs.emailEnabled !== undefined ? { emailEnabled: prefs.emailEnabled } : {}),
      ...(prefs.marketingEnabled !== undefined ? { marketingEnabled: prefs.marketingEnabled } : {}),
      updatedAt: new Date(),
    })
    .where(eq(notificationPreferences.id, existing.id))
    .returning();
  return updated;
}
