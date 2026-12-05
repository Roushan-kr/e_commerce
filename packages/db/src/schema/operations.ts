import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { orders } from './commerce';
import { merchants, products } from './merchants';

// --- Promotions & Coupons ---
export const couponFundingOwnerEnum = pgEnum('coupon_funding_owner', ['platform', 'merchant']);
export const couponDiscountTypeEnum = pgEnum('coupon_discount_type', ['percentage', 'fixed']);
export const couponStatusEnum = pgEnum('coupon_status', ['active', 'inactive', 'expired']);
export const couponRedemptionStatusEnum = pgEnum('coupon_redemption_status', [
  'reserved',
  'consumed',
  'released',
]);

export const coupons = pgTable(
  'coupons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull(),
    fundingOwner: couponFundingOwnerEnum('funding_owner').notNull(),
    merchantId: uuid('merchant_id').references(() => merchants.id, { onDelete: 'cascade' }),
    discountType: couponDiscountTypeEnum('discount_type').notNull(),
    /** Basis points (e.g. 1000 = 10%) for percentage, or integer paise for fixed. */
    discountValue: integer('discount_value').notNull(),
    minCartPaise: integer('min_cart_paise').notNull().default(0),
    maxDiscountPaise: integer('max_discount_paise'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    maxTotalRedemptions: integer('max_total_redemptions'),
    maxPerCustomerRedemptions: integer('max_per_customer_redemptions').notNull().default(1),
    currentRedemptions: integer('current_redemptions').notNull().default(0),
    firstOrderOnly: boolean('first_order_only').notNull().default(false),
    eligibleProductIds: jsonb('eligible_product_ids').$type<string[] | null>(),
    status: couponStatusEnum('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('coupons_code_unique').on(table.code),
    index('coupons_merchant_id_idx').on(table.merchantId),
  ],
);

export const couponRedemptions = pgTable(
  'coupon_redemptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    couponId: uuid('coupon_id')
      .notNull()
      .references(() => coupons.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id').references(() => users.id, { onDelete: 'set null' }),
    customerEmail: text('customer_email').notNull(),
    discountPaise: integer('discount_paise').notNull(),
    fundingOwner: couponFundingOwnerEnum('funding_owner').notNull(),
    status: couponRedemptionStatusEnum('status').notNull().default('reserved'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('coupon_redemptions_coupon_order_unique').on(table.couponId, table.orderId),
    index('coupon_redemptions_customer_idx').on(table.couponId, table.customerId),
    index('coupon_redemptions_email_idx').on(table.couponId, table.customerEmail),
  ],
);

// --- Product Reviews & Ratings ---
export const reviewStatusEnum = pgEnum('review_status', [
  'pending',
  'published',
  'rejected',
  'hidden',
]);

export const productReviews = pgTable(
  'product_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    status: reviewStatusEnum('status').notNull().default('published'),
    isReported: boolean('is_reported').notNull().default(false),
    reportReason: text('report_reason'),
    merchantReply: text('merchant_reply'),
    merchantRepliedAt: timestamp('merchant_replied_at', { withTimezone: true }),
    moderatedByUserId: uuid('moderated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('product_reviews_customer_product_order_unique').on(
      table.customerId,
      table.productId,
      table.orderId,
    ),
    index('product_reviews_product_status_idx').on(table.productId, table.status),
    index('product_reviews_merchant_id_idx').on(table.merchantId),
  ],
);

// --- Notifications ---
export const notificationAudienceEnum = pgEnum('notification_audience', [
  'customer',
  'merchant',
  'admin',
]);

export const notificationChannelEnum = pgEnum('notification_channel', ['in_app', 'email']);

export const notificationOutboxStatusEnum = pgEnum('notification_outbox_status', [
  'pending',
  'sent',
  'failed',
]);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id').references(() => merchants.id, { onDelete: 'cascade' }),
    audience: notificationAudienceEnum('audience').notNull(),
    eventType: text('event_type').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notifications_idempotency_key_unique').on(table.idempotencyKey),
    index('notifications_user_id_idx').on(table.userId, table.isRead),
    index('notifications_merchant_id_idx').on(table.merchantId, table.isRead),
  ],
);

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    inAppEnabled: boolean('in_app_enabled').notNull().default(true),
    emailEnabled: boolean('email_enabled').notNull().default(true),
    marketingEnabled: boolean('marketing_enabled').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('notification_preferences_user_unique').on(table.userId)],
);

export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    notificationId: uuid('notification_id')
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    channel: notificationChannelEnum('channel').notNull(),
    recipientEmail: text('recipient_email'),
    status: notificationOutboxStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notification_outbox_status_idx').on(table.status, table.nextRetryAt)],
);

// --- Customer Support & Grievances ---
export const supportTicketCategoryEnum = pgEnum('support_ticket_category', [
  'order',
  'payment',
  'refund',
  'shipping',
  'product',
  'merchant',
  'account',
  'other',
]);

export const supportTicketPriorityEnum = pgEnum('support_ticket_priority', [
  'low',
  'medium',
  'high',
  'urgent',
]);

export const supportTicketStatusEnum = pgEnum('support_ticket_status', [
  'open',
  'in_progress',
  'waiting_for_customer',
  'resolved',
  'closed',
]);

export const supportMessageSenderRoleEnum = pgEnum('support_message_sender_role', [
  'customer',
  'merchant',
  'admin',
]);

export const supportMessageVisibilityEnum = pgEnum('support_message_visibility', [
  'public',
  'internal_note',
]);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketReference: text('ticket_reference').notNull(),
    customerId: uuid('customer_id').references(() => users.id, { onDelete: 'set null' }),
    customerEmail: text('customer_email').notNull(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    merchantId: uuid('merchant_id').references(() => merchants.id, { onDelete: 'set null' }),
    category: supportTicketCategoryEnum('category').notNull(),
    priority: supportTicketPriorityEnum('priority').notNull().default('medium'),
    subject: text('subject').notNull(),
    description: text('description').notNull(),
    status: supportTicketStatusEnum('status').notNull().default('open'),
    assignedAdminUserId: uuid('assigned_admin_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('support_tickets_reference_unique').on(table.ticketReference),
    index('support_tickets_customer_id_idx').on(table.customerId),
    index('support_tickets_merchant_id_idx').on(table.merchantId),
    index('support_tickets_status_idx').on(table.status),
  ],
);

export const supportMessages = pgTable(
  'support_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => supportTickets.id, { onDelete: 'cascade' }),
    senderUserId: uuid('sender_user_id').references(() => users.id, { onDelete: 'set null' }),
    senderRole: supportMessageSenderRoleEnum('sender_role').notNull(),
    visibility: supportMessageVisibilityEnum('visibility').notNull().default('public'),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('support_messages_ticket_id_idx').on(table.ticketId)],
);

export const supportStatusHistory = pgTable(
  'support_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => supportTickets.id, { onDelete: 'cascade' }),
    fromStatus: supportTicketStatusEnum('from_status'),
    toStatus: supportTicketStatusEnum('to_status').notNull(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('support_status_history_ticket_id_idx').on(table.ticketId)],
);

export type Coupon = typeof coupons.$inferSelect;
export type CouponRedemption = typeof couponRedemptions.$inferSelect;
export type ProductReview = typeof productReviews.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type NotificationPreference = typeof notificationPreferences.$inferSelect;
export type NotificationOutbox = typeof notificationOutbox.$inferSelect;
export type SupportTicket = typeof supportTickets.$inferSelect;
export type SupportMessage = typeof supportMessages.$inferSelect;
export type SupportStatusHistory = typeof supportStatusHistory.$inferSelect;
export type SupportTicketStatus = (typeof supportTicketStatusEnum.enumValues)[number];
export type SupportTicketCategory = (typeof supportTicketCategoryEnum.enumValues)[number];
export type SupportTicketPriority = (typeof supportTicketPriorityEnum.enumValues)[number];
