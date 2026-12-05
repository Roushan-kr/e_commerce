import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { merchantOrders } from './commerce';
import { merchants } from './merchants';
import { paymentAllocations } from './payments';

export const ledgerAccountTypeEnum = pgEnum('ledger_account_type', [
  'ASSET',
  'LIABILITY',
  'REVENUE',
  'EXPENSE',
]);

export const ledgerEntryDirectionEnum = pgEnum('ledger_entry_direction', ['DEBIT', 'CREDIT']);

export const merchantPayableStatusEnum = pgEnum('merchant_payable_status', [
  'pending',
  'available',
  'settled',
  'reversed',
]);

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    accountType: ledgerAccountTypeEnum('account_type').notNull(),
    merchantId: uuid('merchant_id').references(() => merchants.id, { onDelete: 'restrict' }),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ledger_accounts_code_unique').on(table.code),
    index('ledger_accounts_merchant_id_idx').on(table.merchantId),
  ],
);

export const ledgerJournals = pgTable(
  'ledger_journals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    referenceType: text('reference_type').notNull(),
    referenceId: uuid('reference_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    description: text('description').notNull(),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ledger_journals_idempotency_key_unique').on(table.idempotencyKey),
    index('ledger_journals_reference_idx').on(table.referenceType, table.referenceId),
  ],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    journalId: uuid('journal_id')
      .notNull()
      .references(() => ledgerJournals.id, { onDelete: 'restrict' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    direction: ledgerEntryDirectionEnum('direction').notNull(),
    /** Always positive integer paise. Direction determines DEBIT vs CREDIT. */
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ledger_entries_journal_id_idx').on(table.journalId),
    index('ledger_entries_account_id_idx').on(table.accountId),
  ],
);

export const merchantPayables = pgTable(
  'merchant_payables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    paymentAllocationId: uuid('payment_allocation_id')
      .notNull()
      .references(() => paymentAllocations.id, { onDelete: 'restrict' }),
    amountPaise: integer('amount_paise').notNull(),
    status: merchantPayableStatusEnum('status').notNull().default('available'),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('merchant_payables_allocation_unique').on(table.paymentAllocationId),
    index('merchant_payables_merchant_id_idx').on(table.merchantId),
  ],
);

export const platformCommissions = pgTable(
  'platform_commissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    paymentAllocationId: uuid('payment_allocation_id')
      .notNull()
      .references(() => paymentAllocations.id, { onDelete: 'restrict' }),
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('platform_commissions_allocation_unique').on(table.paymentAllocationId),
    index('platform_commissions_merchant_id_idx').on(table.merchantId),
  ],
);

export type LedgerAccount = typeof ledgerAccounts.$inferSelect;
export type LedgerJournal = typeof ledgerJournals.$inferSelect;
export type LedgerEntry = typeof ledgerEntries.$inferSelect;
export type MerchantPayable = typeof merchantPayables.$inferSelect;
export type PlatformCommission = typeof platformCommissions.$inferSelect;
