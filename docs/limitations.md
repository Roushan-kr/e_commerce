# Known Limitations & Deferred Work (Post-Phase 8)

> **Reference:** Current technical and functional limitations as of Phase 8 completion. See [Agents.md](Agents.md), [phase8-production-readiness.md](phase8-production-readiness.md), and [../docs.md](../docs.md) for production readiness details.

## 1. Infrastructure & Deployment (Phase 9)
- **Local-first runtime:** The platform runs on local Next.js + Docker Compose (`postgres` on port `55432`, `redis` on `6379`). Cloudflare Workers (`wrangler.jsonc`), Hyperdrive, Cloudflare Queues, Cloudflare for SaaS custom domains, Meilisearch, and MinIO are not yet deployed.
- **Local file storage:** Product images (`apps/web/src/lib/storage.ts`) and invoice PDFs (`packages/tax`) use local filesystem storage in dev rather than Cloudflare R2 (`R2Bucket`).
- **Workers runtime adaptations:** `packages/db` uses `postgres` (TCP) and `packages/auth` uses native `argon2`; both require Cloudflare-compatible adapters (Hyperdrive + Argon2 WASM/Web Crypto) before Workers deployment.
- **No external cron trigger wired:** `JobRunner` (`packages/config/src/jobs.ts`) provides idempotent execution with bounded retries and dead-letter recording, but Cloudflare Cron Triggers / Queues are not yet deployed to invoke maintenance jobs automatically.
- **Windows sandbox `pnpm build`:** `next build` hits Windows sandbox `EPERM` on `mkdir`; production builds must run in CI/CD or outside the sandbox.

## 2. Authentication & Security
- **Missing auth flows:** Password reset (`password_reset_tokens`), email/SMS verification, MFA for platform administrators, and dedicated customer `/login` & `/register` UI pages are not yet implemented.
- **Role separation for Support Staff:** `packages/auth` and `/admin/support` currently authorize `PLATFORM_OWNER`; a dedicated `PLATFORM_SUPPORT_STAFF` role with restricted non-financial permissions is not yet separated.
- **Database-level RLS:** Tenant isolation is enforced in server-side Drizzle queries (`merchantId` scoping) rather than PostgreSQL Row-Level Security (RLS) policies.

## 3. Commerce, Payments & Shipping
- **Pre-payment shipping & COD UI:** Coupons, discounts, and GST (`taxPaise`) are calculated at checkout, while pre-payment `shippingPaise` defaults to `0` and `POST /api/checkout` creates prepaid `pending_payment` orders.
- **Live provider sandboxes:** `CashfreePaymentProvider` and `ShiprocketShippingProvider` are implemented but disabled by default (`mock` adapters); live sandbox/production credentials and actual merchant bank payouts (`settlements`) are not enabled.
- **Reverse pickup & COD ledger:** Forward shipments, NDR, and RTO tracking exist, but customer-initiated reverse pickups and COD remittance ledger postings are not yet wired.

## 4. Notifications, Reviews, Support & Search
- **Mock email & no SMS/WhatsApp:** `packages/notifications` uses `MockEmailProviderAdapter`; real SMTP/Resend/SES, SMS, and WhatsApp adapters are not yet wired.
- **Reviews & Support extras:** Review image uploads, helpfulness voting, merchant public replies, support file attachments, and automated statutory SLA escalation alerts are deferred.
- **Search:** Meilisearch product/merchant indexing is not yet wired.

## 5. Indian Compliance & DPDP
- **CA sign-off & E-Invoicing:** GST/HSN, TCS (Sec 52), TDS (Sec 194-O), invoices, credit notes, and draft CSV reports are implemented, but require CA sign-off; E-Invoicing (IRN) and E-Way Bill generation are out of scope.
- **DPDP workflows:** Full DPDP data export and deletion workflows are deferred.
