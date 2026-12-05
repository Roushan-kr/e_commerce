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
import { merchantOrders } from './commerce';
import { merchants } from './merchants';

export const shippingProviderEnum = pgEnum('shipping_provider', ['mock', 'shiprocket']);

export const shipmentStatusEnum = pgEnum('shipment_status', [
  'pending',
  'rate_selected',
  'shipment_created',
  'awb_assigned',
  'pickup_scheduled',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'delivery_failed',
  'ndr',
  'rto_initiated',
  'rto_in_transit',
  'rto_delivered',
  'cancelled',
]);

export const ndrResolutionEnum = pgEnum('ndr_resolution', [
  'reattempt_delivery',
  'update_address',
  'update_phone',
  'customer_contacted',
  'return_to_origin',
]);

export const ndrStatusEnum = pgEnum('ndr_status', ['open', 'in_progress', 'resolved']);

export const codCollectionStatusEnum = pgEnum('cod_collection_status', [
  'pending',
  'collected',
  'partially_remitted',
  'remitted',
  'discrepancy',
]);

export const shippingWebhookStatusEnum = pgEnum('shipping_webhook_status', [
  'received',
  'processed',
  'ignored',
  'failed',
]);

export const merchantPickupAddresses = pgTable(
  'merchant_pickup_addresses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    contactName: text('contact_name').notNull(),
    contactPhone: text('contact_phone').notNull(),
    addressLine1: text('address_line_1').notNull(),
    addressLine2: text('address_line_2'),
    city: text('city').notNull(),
    state: text('state').notNull(),
    postalCode: text('postal_code').notNull(),
    countryCode: text('country_code').notNull().default('IN'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('merchant_pickup_addresses_merchant_id_idx').on(table.merchantId)],
);

export const shippingPackages = pgTable(
  'shipping_packages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    pickupAddressId: uuid('pickup_address_id')
      .notNull()
      .references(() => merchantPickupAddresses.id, { onDelete: 'restrict' }),
    packageReference: text('package_reference').notNull(),
    lengthCm: integer('length_cm').notNull(),
    breadthCm: integer('breadth_cm').notNull(),
    heightCm: integer('height_cm').notNull(),
    weightGrams: integer('weight_grams').notNull(),
    declaredValuePaise: integer('declared_value_paise').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('shipping_packages_merchant_order_id_idx').on(table.merchantOrderId),
    index('shipping_packages_merchant_id_idx').on(table.merchantId),
  ],
);

export const shippingRateQuotes = pgTable(
  'shipping_rate_quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'cascade' }),
    provider: shippingProviderEnum('provider').notNull(),
    courierCode: text('courier_code').notNull(),
    courierName: text('courier_name').notNull(),
    shippingCostPaise: integer('shipping_cost_paise').notNull(),
    estimatedDeliveryDays: integer('estimated_delivery_days').notNull(),
    currency: text('currency').notNull().default('INR'),
    quoteReference: text('quote_reference').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('shipping_rate_quotes_merchant_order_id_idx').on(table.merchantOrderId),
    index('shipping_rate_quotes_expires_at_idx').on(table.expiresAt),
  ],
);

export const shipments = pgTable(
  'shipments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'restrict' }),
    shippingPackageId: uuid('shipping_package_id')
      .notNull()
      .references(() => shippingPackages.id, { onDelete: 'restrict' }),
    provider: shippingProviderEnum('provider').notNull(),
    providerShipmentId: text('provider_shipment_id'),
    providerOrderId: text('provider_order_id'),
    awbCode: text('awb_code'),
    courierName: text('courier_name'),
    trackingUrl: text('tracking_url'),
    labelUrl: text('label_url'),
    status: shipmentStatusEnum('status').notNull().default('pending'),
    shippingCostPaise: integer('shipping_cost_paise').notNull().default(0),
    customerShippingChargePaise: integer('customer_shipping_charge_paise').notNull().default(0),
    currency: text('currency').notNull().default('INR'),
    estimatedDeliveryAt: timestamp('estimated_delivery_at', { withTimezone: true }),
    shippedAt: timestamp('shipped_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('shipments_package_unique').on(table.shippingPackageId),
    index('shipments_merchant_order_id_idx').on(table.merchantOrderId),
    index('shipments_merchant_id_idx').on(table.merchantId),
    index('shipments_awb_code_idx').on(table.awbCode),
  ],
);

export const shipmentEvents = pgTable(
  'shipment_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipments.id, { onDelete: 'cascade' }),
    providerEventId: text('provider_event_id').notNull(),
    eventType: text('event_type').notNull(),
    status: shipmentStatusEnum('status').notNull(),
    description: text('description').notNull(),
    location: text('location'),
    eventTimestamp: timestamp('event_timestamp', { withTimezone: true }).notNull(),
    rawEventReference: text('raw_event_reference'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('shipment_events_shipment_provider_event_unique').on(
      table.shipmentId,
      table.providerEventId,
    ),
    index('shipment_events_shipment_id_idx').on(table.shipmentId),
  ],
);

export const shippingWebhookEvents = pgTable(
  'shipping_webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: shippingProviderEnum('provider').notNull(),
    providerEventId: text('provider_event_id').notNull(),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    signatureVerified: boolean('signature_verified').notNull(),
    processingStatus: shippingWebhookStatusEnum('processing_status').notNull().default('received'),
    processingAttempts: integer('processing_attempts').notNull().default(1),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('shipping_webhook_events_provider_event_unique').on(
      table.provider,
      table.providerEventId,
    ),
  ],
);

export const ndrRecords = pgTable(
  'ndr_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipments.id, { onDelete: 'cascade' }),
    providerReference: text('provider_reference'),
    reasonCode: text('reason_code').notNull(),
    reasonDescription: text('reason_description').notNull(),
    status: ndrStatusEnum('status').notNull().default('open'),
    resolution: ndrResolutionEnum('resolution'),
    resolutionNotes: text('resolution_notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ndr_records_shipment_id_idx').on(table.shipmentId)],
);

export const codCollections = pgTable(
  'cod_collections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipments.id, { onDelete: 'restrict' }),
    merchantOrderId: uuid('merchant_order_id')
      .notNull()
      .references(() => merchantOrders.id, { onDelete: 'restrict' }),
    expectedCodPaise: integer('expected_cod_paise').notNull(),
    collectedCodPaise: integer('collected_cod_paise').notNull().default(0),
    remittedCodPaise: integer('remitted_cod_paise').notNull().default(0),
    provider: shippingProviderEnum('provider').notNull(),
    providerReference: text('provider_reference'),
    collectionStatus: codCollectionStatusEnum('collection_status').notNull().default('pending'),
    remittedAt: timestamp('remitted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('cod_collections_shipment_unique').on(table.shipmentId),
    index('cod_collections_merchant_order_idx').on(table.merchantOrderId),
  ],
);

export type MerchantPickupAddress = typeof merchantPickupAddresses.$inferSelect;
export type ShippingPackage = typeof shippingPackages.$inferSelect;
export type ShippingRateQuote = typeof shippingRateQuotes.$inferSelect;
export type Shipment = typeof shipments.$inferSelect;
export type ShipmentEvent = typeof shipmentEvents.$inferSelect;
export type ShippingWebhookEvent = typeof shippingWebhookEvents.$inferSelect;
export type NdrRecord = typeof ndrRecords.$inferSelect;
export type CodCollection = typeof codCollections.$inferSelect;
export type ShipmentStatus = (typeof shipmentStatusEnum.enumValues)[number];
export type NdrResolution = (typeof ndrResolutionEnum.enumValues)[number];
export type ShippingProviderName = (typeof shippingProviderEnum.enumValues)[number];
