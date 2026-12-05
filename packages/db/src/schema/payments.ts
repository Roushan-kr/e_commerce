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
import { merchantOrders, orders } from './commerce';
import { merchants } from './merchants';

export const paymentProviderEnum = pgEnum('payment_provider', ['mock', 'cashfree']);

export const paymentAttemptStatusEnum = pgEnum('payment_attempt_status', [
  'created',
  'pending',
  'authorized',
  'succeeded',
  'failed',
  'cancelled',
  'expired',
]);

export const webhookProcessingStatusEnum = pgEnum('webhook_processing_status', [
  'received',
  'processed',
  'ignored',
  'failed',
]);

export const refundStatusEnum = pgEnum('refund_status', ['pending', 'succeeded', 'failed']);

export const paymentAttempts = pgTable(
  'payment_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    provider: paymentProviderEnum('provider').notNull(),
    providerOrderId: text('provider_order_id').notNull(),
    providerPaymentId: text('provider_payment_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: paymentAttemptStatusEnum('status').notNull().default('created'),
    failureCode: text('failure_code'),
    failureMessage: text('failure_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex('payment_attempts_idempotency_key_unique').on(table.idempotencyKey),
    uniqueIndex('payment_attempts_provider_order_unique').on(
      table.provider,
      table.providerOrderId,
    ),
    index('payment_attempts_order_id_idx').on(table.orderId),
  ],
);

export const paymentAllocations = pgTable(
  'payment_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentAttemptId: uuid('payment_attempt_id')
      .notNull()
      .references(() => paymentAttempts.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    grossAmountPaise: integer('gross_amount_paise').notNull(),
    commissionPaise: integer('commission_paise').notNull(),
    merchantPayablePaise: integer('merchant_payable_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payment_allocations_attempt_suborder_unique').on(
      table.paymentAttemptId,
      table.merchantOrderId,
    ),
    index('payment_allocations_order_id_idx').on(table.orderId),
    index('payment_allocations_merchant_id_idx').on(table.merchantId),
  ],
);

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: paymentProviderEnum('provider').notNull(),
    eventId: text('event_id').notNull(),
    eventType: text('event_type').notNull(),
    signatureValid: boolean('signature_valid').notNull(),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull(),
    processingStatus: webhookProcessingStatusEnum('processing_status')
      .notNull()
      .default('received'),
    errorMessage: text('error_message'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('webhook_events_provider_event_unique').on(table.provider, table.eventId),
    index('webhook_events_status_idx').on(table.processingStatus),
  ],
);

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    paymentAttemptId: uuid('payment_attempt_id')
      .notNull()
      .references(() => paymentAttempts.id, { onDelete: 'restrict' }),
    provider: paymentProviderEnum('provider').notNull(),
    providerRefundId: text('provider_refund_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    commissionReversedPaise: integer('commission_reversed_paise').notNull(),
    merchantDeductionPaise: integer('merchant_deduction_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: refundStatusEnum('status').notNull().default('pending'),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('refunds_idempotency_key_unique').on(table.idempotencyKey),
    index('refunds_order_id_idx').on(table.orderId),
    index('refunds_merchant_order_id_idx').on(table.merchantOrderId),
  ],
);

export type PaymentAttempt = typeof paymentAttempts.$inferSelect;
export type PaymentAllocation = typeof paymentAllocations.$inferSelect;
export type WebhookEvent = typeof webhookEvents.$inferSelect;
export type Refund = typeof refunds.$inferSelect;
export type PaymentProviderName = (typeof paymentProviderEnum.enumValues)[number];
export type PaymentAttemptStatus = (typeof paymentAttemptStatusEnum.enumValues)[number];
