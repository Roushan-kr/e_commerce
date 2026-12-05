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
import { merchantOrders, orders } from './commerce';
import { merchants } from './merchants';
import { refunds } from './payments';

export const gstRegistrationTypeEnum = pgEnum('gst_registration_type', [
  'regular',
  'composition',
  'unregistered',
]);

export const gstRegistrationStatusEnum = pgEnum('gst_registration_status', [
  'active',
  'pending',
  'inactive',
]);

export const taxVerificationStatusEnum = pgEnum('tax_verification_status', [
  'unverified',
  'verified',
  'rejected',
]);

export const taxPricingModeEnum = pgEnum('tax_pricing_mode', ['exclusive', 'inclusive']);

export const invoiceTypeEnum = pgEnum('invoice_type', [
  'seller_tax_invoice',
  'platform_commission_invoice',
]);

export const invoiceStatusEnum = pgEnum('invoice_status', ['issued', 'cancelled']);

export const tcsStatusEnum = pgEnum('tcs_status', [
  'calculated',
  'payable',
  'reconciled',
  'adjusted',
]);

export const tdsStatusEnum = pgEnum('tds_status', [
  'calculated',
  'payable',
  'reconciled',
  'flagged_missing_pan',
  'adjusted',
]);

export const merchantTaxProfiles = pgTable(
  'merchant_tax_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    legalBusinessName: text('legal_business_name').notNull(),
    gstin: text('gstin'),
    pan: text('pan'),
    addressLine1: text('address_line_1').notNull(),
    city: text('city').notNull(),
    state: text('state').notNull(),
    stateCode: text('state_code').notNull(),
    postalCode: text('postal_code').notNull(),
    registrationType: gstRegistrationTypeEnum('registration_type').notNull().default('regular'),
    gstRegistrationStatus: gstRegistrationStatusEnum('gst_registration_status')
      .notNull()
      .default('active'),
    invoicePrefix: text('invoice_prefix').notNull(),
    nextInvoiceSeq: integer('next_invoice_seq').notNull().default(1),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
    verificationStatus: taxVerificationStatusEnum('verification_status')
      .notNull()
      .default('unverified'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('merchant_tax_profiles_merchant_unique').on(table.merchantId)],
);

export const platformTaxProfiles = pgTable('platform_tax_profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  legalName: text('legal_name').notNull(),
  gstin: text('gstin').notNull(),
  pan: text('pan').notNull(),
  addressLine1: text('address_line_1').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  stateCode: text('state_code').notNull(),
  postalCode: text('postal_code').notNull(),
  invoicePrefix: text('invoice_prefix').notNull().default('PLAT-'),
  nextInvoiceSeq: integer('next_invoice_seq').notNull().default(1),
  commissionSacCode: text('commission_sac_code').notNull().default('998599'),
  commissionGstRateBps: integer('commission_gst_rate_bps').notNull().default(1800),
  tcsRateBps: integer('tcs_rate_bps').notNull().default(50),
  tdsRateBps: integer('tds_rate_bps').notNull().default(100),
  tdsThresholdPaise: integer('tds_threshold_paise').notNull().default(50_000_000),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const taxClassifications = pgTable(
  'tax_classifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    hsnSacCode: text('hsn_sac_code').notNull(),
    gstRateBps: integer('gst_rate_bps').notNull(),
    isExempt: boolean('is_exempt').notNull().default(false),
    isZeroRated: boolean('is_zero_rated').notNull().default(false),
    pricingMode: taxPricingModeEnum('pricing_mode').notNull().default('exclusive'),
    version: integer('version').notNull().default(1),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('tax_classifications_code_unique').on(table.code)],
);

export const taxConfigAuditLogs = pgTable(
  'tax_config_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    fieldName: text('field_name').notNull(),
    previousValue: text('previous_value'),
    newValue: text('new_value').notNull(),
    effectiveDate: timestamp('effective_date', { withTimezone: true }).notNull().defaultNow(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('tax_config_audit_entity_idx').on(table.entityType, table.entityId)],
);

export const taxAccessAuditLogs = pgTable(
  'tax_access_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    merchantId: uuid('merchant_id').references(() => merchants.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('tax_access_audit_actor_idx').on(table.actorUserId)],
);

export interface InvoiceLineSnapshot {
  description: string;
  hsnSacCode: string;
  quantity: number;
  unitPricePaise: number;
  discountPaise: number;
  taxableAmountPaise: number;
  gstRateBps: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceNumber: text('invoice_number').notNull(),
    invoiceType: invoiceTypeEnum('invoice_type').notNull(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    sellerLegalName: text('seller_legal_name').notNull(),
    sellerGstin: text('seller_gstin'),
    sellerStateCode: text('seller_state_code').notNull(),
    buyerName: text('buyer_name').notNull(),
    buyerStateCode: text('buyer_state_code').notNull(),
    placeOfSupplyStateCode: text('place_of_supply_state_code').notNull(),
    taxableAmountPaise: integer('taxable_amount_paise').notNull(),
    cgstPaise: integer('cgst_paise').notNull(),
    sgstPaise: integer('sgst_paise').notNull(),
    igstPaise: integer('igst_paise').notNull(),
    shippingPaise: integer('shipping_paise').notNull().default(0),
    shippingTaxPaise: integer('shipping_tax_paise').notNull().default(0),
    totalAmountPaise: integer('total_amount_paise').notNull(),
    lineItemsSnapshot: jsonb('line_items_snapshot').$type<InvoiceLineSnapshot[]>().notNull(),
    pdfStorageRef: text('pdf_storage_ref'),
    status: invoiceStatusEnum('status').notNull().default('issued'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('invoices_number_unique').on(table.invoiceNumber),
    uniqueIndex('invoices_type_suborder_unique').on(table.invoiceType, table.merchantOrderId),
    index('invoices_order_id_idx').on(table.orderId),
    index('invoices_merchant_id_idx').on(table.merchantId),
  ],
);

export const creditNotes = pgTable(
  'credit_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    creditNoteNumber: text('credit_note_number').notNull(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    refundId: uuid('refund_id').references(() => refunds.id, { onDelete: 'set null' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    taxableReversalPaise: integer('taxable_reversal_paise').notNull(),
    cgstReversalPaise: integer('cgst_reversal_paise').notNull(),
    sgstReversalPaise: integer('sgst_reversal_paise').notNull(),
    igstReversalPaise: integer('igst_reversal_paise').notNull(),
    totalReversalPaise: integer('total_reversal_paise').notNull(),
    lineItemsSnapshot: jsonb('line_items_snapshot').$type<InvoiceLineSnapshot[]>().notNull(),
    reason: text('reason').notNull(),
    pdfStorageRef: text('pdf_storage_ref'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('credit_notes_number_unique').on(table.creditNoteNumber),
    index('credit_notes_invoice_id_idx').on(table.invoiceId),
    index('credit_notes_merchant_id_idx').on(table.merchantId),
  ],
);

export const tcsRecords = pgTable(
  'tcs_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    periodMonth: text('period_month').notNull(),
    taxableValuePaise: integer('taxable_value_paise').notNull(),
    tcsRateBps: integer('tcs_rate_bps').notNull(),
    tcsAmountPaise: integer('tcs_amount_paise').notNull(),
    status: tcsStatusEnum('status').notNull().default('calculated'),
    ledgerJournalId: uuid('ledger_journal_id'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tcs_records_suborder_unique').on(table.merchantOrderId),
    index('tcs_records_merchant_period_idx').on(table.merchantId, table.periodMonth),
  ],
);

export const tdsRecords = pgTable(
  'tds_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    periodMonth: text('period_month').notNull(),
    grossAmountPaise: integer('gross_amount_paise').notNull(),
    tdsRateBps: integer('tds_rate_bps').notNull(),
    tdsAmountPaise: integer('tds_amount_paise').notNull(),
    panAvailable: boolean('pan_available').notNull(),
    panVerified: boolean('pan_verified').notNull(),
    exemptionApplied: boolean('exemption_applied').notNull().default(false),
    status: tdsStatusEnum('status').notNull().default('calculated'),
    ledgerJournalId: uuid('ledger_journal_id'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tds_records_suborder_unique').on(table.merchantOrderId),
    index('tds_records_merchant_period_idx').on(table.merchantId, table.periodMonth),
  ],
);

export type MerchantTaxProfile = typeof merchantTaxProfiles.$inferSelect;
export type PlatformTaxProfile = typeof platformTaxProfiles.$inferSelect;
export type TaxClassification = typeof taxClassifications.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type CreditNote = typeof creditNotes.$inferSelect;
export type TcsRecord = typeof tcsRecords.$inferSelect;
export type TdsRecord = typeof tdsRecords.$inferSelect;
