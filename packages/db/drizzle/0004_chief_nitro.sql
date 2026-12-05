CREATE TYPE "public"."cod_collection_status" AS ENUM('pending', 'collected', 'partially_remitted', 'remitted', 'discrepancy');--> statement-breakpoint
CREATE TYPE "public"."ndr_resolution" AS ENUM('reattempt_delivery', 'update_address', 'update_phone', 'customer_contacted', 'return_to_origin');--> statement-breakpoint
CREATE TYPE "public"."ndr_status" AS ENUM('open', 'in_progress', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."shipment_status" AS ENUM('pending', 'rate_selected', 'shipment_created', 'awb_assigned', 'pickup_scheduled', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'delivery_failed', 'ndr', 'rto_initiated', 'rto_in_transit', 'rto_delivered', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."shipping_provider" AS ENUM('mock', 'shiprocket');--> statement-breakpoint
CREATE TYPE "public"."shipping_webhook_status" AS ENUM('received', 'processed', 'ignored', 'failed');--> statement-breakpoint
CREATE TABLE "cod_collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shipment_id" uuid NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"expected_cod_paise" integer NOT NULL,
	"collected_cod_paise" integer DEFAULT 0 NOT NULL,
	"remitted_cod_paise" integer DEFAULT 0 NOT NULL,
	"provider" "shipping_provider" NOT NULL,
	"provider_reference" text,
	"collection_status" "cod_collection_status" DEFAULT 'pending' NOT NULL,
	"remitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "merchant_pickup_addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"contact_name" text NOT NULL,
	"contact_phone" text NOT NULL,
	"address_line_1" text NOT NULL,
	"address_line_2" text,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"postal_code" text NOT NULL,
	"country_code" text DEFAULT 'IN' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ndr_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shipment_id" uuid NOT NULL,
	"provider_reference" text,
	"reason_code" text NOT NULL,
	"reason_description" text NOT NULL,
	"status" "ndr_status" DEFAULT 'open' NOT NULL,
	"resolution" "ndr_resolution",
	"resolution_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shipment_id" uuid NOT NULL,
	"provider_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"status" "shipment_status" NOT NULL,
	"description" text NOT NULL,
	"location" text,
	"event_timestamp" timestamp with time zone NOT NULL,
	"raw_event_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"merchant_id" uuid NOT NULL,
	"shipping_package_id" uuid NOT NULL,
	"provider" "shipping_provider" NOT NULL,
	"provider_shipment_id" text,
	"provider_order_id" text,
	"awb_code" text,
	"courier_name" text,
	"tracking_url" text,
	"label_url" text,
	"status" "shipment_status" DEFAULT 'pending' NOT NULL,
	"shipping_cost_paise" integer DEFAULT 0 NOT NULL,
	"customer_shipping_charge_paise" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"estimated_delivery_at" timestamp with time zone,
	"shipped_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipping_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"merchant_id" uuid NOT NULL,
	"pickup_address_id" uuid NOT NULL,
	"package_reference" text NOT NULL,
	"length_cm" integer NOT NULL,
	"breadth_cm" integer NOT NULL,
	"height_cm" integer NOT NULL,
	"weight_grams" integer NOT NULL,
	"declared_value_paise" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipping_rate_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"provider" "shipping_provider" NOT NULL,
	"courier_code" text NOT NULL,
	"courier_name" text NOT NULL,
	"shipping_cost_paise" integer NOT NULL,
	"estimated_delivery_days" integer NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"quote_reference" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipping_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" "shipping_provider" NOT NULL,
	"provider_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"signature_verified" boolean NOT NULL,
	"processing_status" "shipping_webhook_status" DEFAULT 'received' NOT NULL,
	"processing_attempts" integer DEFAULT 1 NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "cod_collections" ADD CONSTRAINT "cod_collections_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cod_collections" ADD CONSTRAINT "cod_collections_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_pickup_addresses" ADD CONSTRAINT "merchant_pickup_addresses_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ndr_records" ADD CONSTRAINT "ndr_records_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_shipping_package_id_shipping_packages_id_fk" FOREIGN KEY ("shipping_package_id") REFERENCES "public"."shipping_packages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_packages" ADD CONSTRAINT "shipping_packages_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_packages" ADD CONSTRAINT "shipping_packages_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_packages" ADD CONSTRAINT "shipping_packages_pickup_address_id_merchant_pickup_addresses_id_fk" FOREIGN KEY ("pickup_address_id") REFERENCES "public"."merchant_pickup_addresses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_rate_quotes" ADD CONSTRAINT "shipping_rate_quotes_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cod_collections_shipment_unique" ON "cod_collections" USING btree ("shipment_id");--> statement-breakpoint
CREATE INDEX "cod_collections_merchant_order_idx" ON "cod_collections" USING btree ("merchant_order_id");--> statement-breakpoint
CREATE INDEX "merchant_pickup_addresses_merchant_id_idx" ON "merchant_pickup_addresses" USING btree ("merchant_id");--> statement-breakpoint
CREATE INDEX "ndr_records_shipment_id_idx" ON "ndr_records" USING btree ("shipment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shipment_events_shipment_provider_event_unique" ON "shipment_events" USING btree ("shipment_id","provider_event_id");--> statement-breakpoint
CREATE INDEX "shipment_events_shipment_id_idx" ON "shipment_events" USING btree ("shipment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shipments_package_unique" ON "shipments" USING btree ("shipping_package_id");--> statement-breakpoint
CREATE INDEX "shipments_merchant_order_id_idx" ON "shipments" USING btree ("merchant_order_id");--> statement-breakpoint
CREATE INDEX "shipments_merchant_id_idx" ON "shipments" USING btree ("merchant_id");--> statement-breakpoint
CREATE INDEX "shipments_awb_code_idx" ON "shipments" USING btree ("awb_code");--> statement-breakpoint
CREATE INDEX "shipping_packages_merchant_order_id_idx" ON "shipping_packages" USING btree ("merchant_order_id");--> statement-breakpoint
CREATE INDEX "shipping_packages_merchant_id_idx" ON "shipping_packages" USING btree ("merchant_id");--> statement-breakpoint
CREATE INDEX "shipping_rate_quotes_merchant_order_id_idx" ON "shipping_rate_quotes" USING btree ("merchant_order_id");--> statement-breakpoint
CREATE INDEX "shipping_rate_quotes_expires_at_idx" ON "shipping_rate_quotes" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "shipping_webhook_events_provider_event_unique" ON "shipping_webhook_events" USING btree ("provider","provider_event_id");