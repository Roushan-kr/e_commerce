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
import { merchants, products } from './merchants';

export const parentOrderStatusEnum = pgEnum('parent_order_status', [
  'pending_payment',
  'confirmed',
  'partially_cancelled',
  'cancelled',
  'completed',
]);

export const merchantOrderStatusEnum = pgEnum('merchant_order_status', [
  'pending',
  'confirmed',
  'processing',
  'cancelled',
  'completed',
]);

export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'paid',
  'failed',
  'refunded',
  'partially_refunded',
]);

export const inventoryMovementTypeEnum = pgEnum('inventory_movement_type', [
  'reserve',
  'release',
  'commit',
  'adjustment',
]);

export const inventoryReservationStatusEnum = pgEnum('inventory_reservation_status', [
  'active',
  'committed',
  'released',
  'expired',
]);

export interface AddressSnapshot {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export const carts = pgTable(
  'carts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id').references(() => users.id, { onDelete: 'cascade' }),
    guestTokenHash: text('guest_token_hash'),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex('carts_guest_token_hash_unique').on(table.guestTokenHash),
    index('carts_customer_id_idx').on(table.customerId),
  ],
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('cart_items_cart_product_unique').on(table.cartId, table.productId),
    index('cart_items_cart_id_idx').on(table.cartId),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderNumber: text('order_number').notNull(),
    customerId: uuid('customer_id').references(() => users.id, { onDelete: 'set null' }),
    guestTokenHash: text('guest_token_hash'),
    idempotencyKey: text('idempotency_key'),
    cartId: uuid('cart_id'),
    subtotalPaise: integer('subtotal_paise').notNull(),
    discountPaise: integer('discount_paise').notNull().default(0),
    platformDiscountPaise: integer('platform_discount_paise').notNull().default(0),
    merchantDiscountPaise: integer('merchant_discount_paise').notNull().default(0),
    shippingPaise: integer('shipping_paise').notNull().default(0),
    taxableAmountPaise: integer('taxable_amount_paise').notNull().default(0),
    cgstPaise: integer('cgst_paise').notNull().default(0),
    sgstPaise: integer('sgst_paise').notNull().default(0),
    igstPaise: integer('igst_paise').notNull().default(0),
    taxPaise: integer('tax_paise').notNull().default(0),
    placeOfSupplyStateCode: text('place_of_supply_state_code'),
    totalPaise: integer('total_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: parentOrderStatusEnum('status').notNull().default('pending_payment'),
    paymentStatus: paymentStatusEnum('payment_status').notNull().default('pending'),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    customerPhone: text('customer_phone').notNull(),
    shippingAddress: jsonb('shipping_address').$type<AddressSnapshot>().notNull(),
    billingAddress: jsonb('billing_address').$type<AddressSnapshot>().notNull(),
    reservationExpiresAt: timestamp('reservation_expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('orders_order_number_unique').on(table.orderNumber),
    uniqueIndex('orders_idempotency_key_unique').on(table.idempotencyKey),
    index('orders_customer_id_idx').on(table.customerId),
    index('orders_guest_token_hash_idx').on(table.guestTokenHash),
  ],
);

export const merchantOrders = pgTable(
  'merchant_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    merchantOrderNumber: text('merchant_order_number').notNull(),
    subtotalPaise: integer('subtotal_paise').notNull(),
    discountPaise: integer('discount_paise').notNull().default(0),
    platformDiscountPaise: integer('platform_discount_paise').notNull().default(0),
    merchantDiscountPaise: integer('merchant_discount_paise').notNull().default(0),
    shippingPaise: integer('shipping_paise').notNull().default(0),
    taxableAmountPaise: integer('taxable_amount_paise').notNull().default(0),
    cgstPaise: integer('cgst_paise').notNull().default(0),
    sgstPaise: integer('sgst_paise').notNull().default(0),
    igstPaise: integer('igst_paise').notNull().default(0),
    taxPaise: integer('tax_paise').notNull().default(0),
    sellerStateCode: text('seller_state_code'),
    placeOfSupplyStateCode: text('place_of_supply_state_code'),
    taxRuleVersion: integer('tax_rule_version'),
    taxCalculatedAt: timestamp('tax_calculated_at', { withTimezone: true }),
    commissionRateBps: integer('commission_rate_bps').notNull(),
    commissionPaise: integer('commission_paise').notNull(),
    merchantAmountPaise: integer('merchant_amount_paise').notNull(),
    status: merchantOrderStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('merchant_orders_merchant_order_number_unique').on(table.merchantOrderNumber),
    uniqueIndex('merchant_orders_order_merchant_unique').on(table.orderId, table.merchantId),
    index('merchant_orders_merchant_id_idx').on(table.merchantId),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    productSku: text('product_sku'),
    productSlug: text('product_slug').notNull(),
    unitPricePaise: integer('unit_price_paise').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalPaise: integer('line_total_paise').notNull(),
    hsnSacCode: text('hsn_sac_code'),
    taxClassificationCode: text('tax_classification_code'),
    taxRuleVersion: integer('tax_rule_version'),
    taxPricingMode: text('tax_pricing_mode'),
    taxableAmountPaise: integer('taxable_amount_paise').notNull().default(0),
    gstRateBps: integer('gst_rate_bps').notNull().default(0),
    cgstPaise: integer('cgst_paise').notNull().default(0),
    sgstPaise: integer('sgst_paise').notNull().default(0),
    igstPaise: integer('igst_paise').notNull().default(0),
    isExempt: boolean('is_exempt').notNull().default(false),
    isZeroRated: boolean('is_zero_rated').notNull().default(false),
    taxPaise: integer('tax_paise').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('order_items_merchant_order_id_idx').on(table.merchantOrderId)],
);

export const inventoryReservations = pgTable(
  'inventory_reservations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
    status: inventoryReservationStatusEnum('status').notNull().default('active'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('inventory_reservations_order_product_unique').on(table.orderId, table.productId),
    index('inventory_reservations_status_expires_idx').on(table.status, table.expiresAt),
  ],
);

export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    quantityDelta: integer('quantity_delta').notNull(),
    movementType: inventoryMovementTypeEnum('movement_type').notNull(),
    referenceType: text('reference_type').notNull(),
    referenceId: uuid('reference_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('inventory_movements_product_id_idx').on(table.productId),
    index('inventory_movements_reference_idx').on(table.referenceType, table.referenceId),
  ],
);

export type Cart = typeof carts.$inferSelect;
export type CartItem = typeof cartItems.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type MerchantOrder = typeof merchantOrders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type InventoryReservation = typeof inventoryReservations.$inferSelect;
export type InventoryMovement = typeof inventoryMovements.$inferSelect;
export type ParentOrderStatus = (typeof parentOrderStatusEnum.enumValues)[number];
export type MerchantOrderStatus = (typeof merchantOrderStatusEnum.enumValues)[number];
export type PaymentStatus = (typeof paymentStatusEnum.enumValues)[number];
