CREATE TYPE "public"."gst_registration_status" AS ENUM('active', 'pending', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."gst_registration_type" AS ENUM('regular', 'composition', 'unregistered');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('issued', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."invoice_type" AS ENUM('seller_tax_invoice', 'platform_commission_invoice');--> statement-breakpoint
CREATE TYPE "public"."tax_pricing_mode" AS ENUM('exclusive', 'inclusive');--> statement-breakpoint
CREATE TYPE "public"."tax_verification_status" AS ENUM('unverified', 'verified', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."tcs_status" AS ENUM('calculated', 'payable', 'reconciled', 'adjusted');--> statement-breakpoint
CREATE TYPE "public"."tds_status" AS ENUM('calculated', 'payable', 'reconciled', 'flagged_missing_pan', 'adjusted');--> statement-breakpoint
CREATE TABLE "credit_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"credit_note_number" text NOT NULL,
	"invoice_id" uuid NOT NULL,
	"refund_id" uuid,
	"order_id" uuid NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"merchant_id" uuid NOT NULL,
	"taxable_reversal_paise" integer NOT NULL,
	"cgst_reversal_paise" integer NOT NULL,
	"sgst_reversal_paise" integer NOT NULL,
	"igst_reversal_paise" integer NOT NULL,
	"total_reversal_paise" integer NOT NULL,
	"line_items_snapshot" jsonb NOT NULL,
	"reason" text NOT NULL,
	"pdf_storage_ref" text,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_number" text NOT NULL,
	"invoice_type" "invoice_type" NOT NULL,
	"order_id" uuid NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"merchant_id" uuid NOT NULL,
	"seller_legal_name" text NOT NULL,
	"seller_gstin" text,
	"seller_state_code" text NOT NULL,
	"buyer_name" text NOT NULL,
	"buyer_state_code" text NOT NULL,
	"place_of_supply_state_code" text NOT NULL,
	"taxable_amount_paise" integer NOT NULL,
	"cgst_paise" integer NOT NULL,
	"sgst_paise" integer NOT NULL,
	"igst_paise" integer NOT NULL,
	"shipping_paise" integer DEFAULT 0 NOT NULL,
	"shipping_tax_paise" integer DEFAULT 0 NOT NULL,
	"total_amount_paise" integer NOT NULL,
	"line_items_snapshot" jsonb NOT NULL,
	"pdf_storage_ref" text,
	"status" "invoice_status" DEFAULT 'issued' NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "merchant_tax_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"legal_business_name" text NOT NULL,
	"gstin" text,
	"pan" text,
	"address_line_1" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"state_code" text NOT NULL,
	"postal_code" text NOT NULL,
	"registration_type" "gst_registration_type" DEFAULT 'regular' NOT NULL,
	"gst_registration_status" "gst_registration_status" DEFAULT 'active' NOT NULL,
	"invoice_prefix" text NOT NULL,
	"next_invoice_seq" integer DEFAULT 1 NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"verification_status" "tax_verification_status" DEFAULT 'unverified' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_tax_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_name" text NOT NULL,
	"gstin" text NOT NULL,
	"pan" text NOT NULL,
	"address_line_1" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"state_code" text NOT NULL,
	"postal_code" text NOT NULL,
	"invoice_prefix" text DEFAULT 'PLAT-' NOT NULL,
	"next_invoice_seq" integer DEFAULT 1 NOT NULL,
	"commission_sac_code" text DEFAULT '998599' NOT NULL,
	"commission_gst_rate_bps" integer DEFAULT 1800 NOT NULL,
	"tcs_rate_bps" integer DEFAULT 50 NOT NULL,
	"tds_rate_bps" integer DEFAULT 100 NOT NULL,
	"tds_threshold_paise" integer DEFAULT 50000000 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_access_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"merchant_id" uuid,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_classifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"hsn_sac_code" text NOT NULL,
	"gst_rate_bps" integer NOT NULL,
	"is_exempt" boolean DEFAULT false NOT NULL,
	"is_zero_rated" boolean DEFAULT false NOT NULL,
	"pricing_mode" "tax_pricing_mode" DEFAULT 'exclusive' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_config_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"field_name" text NOT NULL,
	"previous_value" text,
	"new_value" text NOT NULL,
	"effective_date" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by_user_id" uuid,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tcs_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"period_month" text NOT NULL,
	"taxable_value_paise" integer NOT NULL,
	"tcs_rate_bps" integer NOT NULL,
	"tcs_amount_paise" integer NOT NULL,
	"status" "tcs_status" DEFAULT 'calculated' NOT NULL,
	"ledger_journal_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tds_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"merchant_order_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"period_month" text NOT NULL,
	"gross_amount_paise" integer NOT NULL,
	"tds_rate_bps" integer NOT NULL,
	"tds_amount_paise" integer NOT NULL,
	"pan_available" boolean NOT NULL,
	"pan_verified" boolean NOT NULL,
	"exemption_applied" boolean DEFAULT false NOT NULL,
	"status" "tds_status" DEFAULT 'calculated' NOT NULL,
	"ledger_journal_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "tax_classification_id" uuid;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "hsn_sac_code" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "tax_pricing_mode" text;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "taxable_amount_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "cgst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "sgst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "igst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "seller_state_code" text;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "place_of_supply_state_code" text;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "tax_rule_version" integer;--> statement-breakpoint
ALTER TABLE "merchant_orders" ADD COLUMN "tax_calculated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "hsn_sac_code" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "tax_classification_code" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "tax_rule_version" integer;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "tax_pricing_mode" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "taxable_amount_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "gst_rate_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "cgst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "sgst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "igst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "is_exempt" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "is_zero_rated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "taxable_amount_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "cgst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "sgst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "igst_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "place_of_supply_state_code" text;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_refund_id_refunds_id_fk" FOREIGN KEY ("refund_id") REFERENCES "public"."refunds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_tax_profiles" ADD CONSTRAINT "merchant_tax_profiles_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_access_audit_logs" ADD CONSTRAINT "tax_access_audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_access_audit_logs" ADD CONSTRAINT "tax_access_audit_logs_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_config_audit_logs" ADD CONSTRAINT "tax_config_audit_logs_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tcs_records" ADD CONSTRAINT "tcs_records_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tcs_records" ADD CONSTRAINT "tcs_records_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tcs_records" ADD CONSTRAINT "tcs_records_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tds_records" ADD CONSTRAINT "tds_records_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tds_records" ADD CONSTRAINT "tds_records_merchant_order_id_merchant_orders_id_fk" FOREIGN KEY ("merchant_order_id") REFERENCES "public"."merchant_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tds_records" ADD CONSTRAINT "tds_records_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "credit_notes_number_unique" ON "credit_notes" USING btree ("credit_note_number");--> statement-breakpoint
CREATE INDEX "credit_notes_invoice_id_idx" ON "credit_notes" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "credit_notes_merchant_id_idx" ON "credit_notes" USING btree ("merchant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_number_unique" ON "invoices" USING btree ("invoice_number");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_type_suborder_unique" ON "invoices" USING btree ("invoice_type","merchant_order_id");--> statement-breakpoint
CREATE INDEX "invoices_order_id_idx" ON "invoices" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "invoices_merchant_id_idx" ON "invoices" USING btree ("merchant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "merchant_tax_profiles_merchant_unique" ON "merchant_tax_profiles" USING btree ("merchant_id");--> statement-breakpoint
CREATE INDEX "tax_access_audit_actor_idx" ON "tax_access_audit_logs" USING btree ("actor_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tax_classifications_code_unique" ON "tax_classifications" USING btree ("code");--> statement-breakpoint
CREATE INDEX "tax_config_audit_entity_idx" ON "tax_config_audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tcs_records_suborder_unique" ON "tcs_records" USING btree ("merchant_order_id");--> statement-breakpoint
CREATE INDEX "tcs_records_merchant_period_idx" ON "tcs_records" USING btree ("merchant_id","period_month");--> statement-breakpoint
CREATE UNIQUE INDEX "tds_records_suborder_unique" ON "tds_records" USING btree ("merchant_order_id");--> statement-breakpoint
CREATE INDEX "tds_records_merchant_period_idx" ON "tds_records" USING btree ("merchant_id","period_month");