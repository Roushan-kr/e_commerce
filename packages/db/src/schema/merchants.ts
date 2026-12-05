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

export const merchantStatusEnum = pgEnum('merchant_status', [
  'REGISTERED',
  'KYC_PENDING',
  'DOCUMENTS_PENDING',
  'PAYMENT_ONBOARDING',
  'UNDER_REVIEW',
  'APPROVED',
  'SUSPENDED',
  'REJECTED',
  'TERMINATED',
]);

export const productStatusEnum = pgEnum('product_status', ['draft', 'active', 'archived']);

export const merchants = pgTable(
  'merchants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    status: merchantStatusEnum('status').notNull().default('REGISTERED'),
    /** Commission rate in basis points (e.g. 1000 = 10.00%). Stored as integer. */
    commissionBps: integer('commission_bps').notNull().default(1000),
    brandPrimaryColor: text('brand_primary_color').notNull().default('#111827'),
    contactEmail: text('contact_email'),
    contactPhone: text('contact_phone'),
    description: text('description'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('merchants_slug_unique').on(table.slug)],
);

export const merchantDomains = pgTable(
  'merchant_domains',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    /** Full hostname without port, e.g. 'merchant1.localhost' or 'shop.example.in'. */
    hostname: text('hostname').notNull(),
    isPrimary: boolean('is_primary').notNull().default(false),
    isVerified: boolean('is_verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('merchant_domains_hostname_unique').on(table.hostname),
    index('merchant_domains_merchant_id_idx').on(table.merchantId),
  ],
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    sku: text('sku'),
    description: text('description'),
    /** Monetary price in integer paise (INR * 100). Never use floating point. */
    pricePaise: integer('price_paise').notNull(),
    compareAtPricePaise: integer('compare_at_price_paise'),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    reservedQuantity: integer('reserved_quantity').notNull().default(0),
    status: productStatusEnum('status').notNull().default('active'),
    taxClassificationId: uuid('tax_classification_id'),
    hsnSacCode: text('hsn_sac_code'),
    taxPricingMode: text('tax_pricing_mode'),
    images: jsonb('images').$type<string[]>().notNull().default([]),
    currency: text('currency').notNull().default('INR'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('products_merchant_slug_unique').on(table.merchantId, table.slug),
    uniqueIndex('products_merchant_sku_unique').on(table.merchantId, table.sku),
    index('products_merchant_id_idx').on(table.merchantId),
    index('products_merchant_status_idx').on(table.merchantId, table.status),
  ],
);

export type Merchant = typeof merchants.$inferSelect;
export type NewMerchant = typeof merchants.$inferInsert;
export type MerchantDomain = typeof merchantDomains.$inferSelect;
export type NewMerchantDomain = typeof merchantDomains.$inferInsert;
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductStatus = (typeof productStatusEnum.enumValues)[number];
