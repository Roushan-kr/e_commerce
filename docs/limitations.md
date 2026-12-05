# Known Limitations & Deferred Work (Phases 1–5)

> **Reference:** Current technical and functional limitations as of Phase 5 implementation. See [Agents.md](Agents.md) for target production requirements.

## 1. Verification Status (Phase 5)
- **Phase 5 checks pending:** Full workspace `pnpm typecheck`, `pnpm test`, `pnpm build`, and the 3-merchant live HTTP smoke test for Phase 5 (`packages/shipping` and `apps/web` shipping routes/UI) were interrupted before completion and still need to be run and verified.

## 2. Infrastructure & Deployment
- **Local-only runtime:** The platform runs on local Next.js + Docker Compose (`postgres` mapped to host port `55432` to avoid host `5432` conflict, `redis`). Cloudflare Workers (`wrangler.jsonc`), Cloudflare Queues, Cloudflare for SaaS custom domains, Meilisearch, and MinIO are not yet wired.
- **Local image storage:** `apps/web/src/lib/storage.ts` uses `LocalDevImageStorageAdapter` writing to `public/uploads/<merchantId>/` rather than Cloudflare R2.
- **No scheduled job runner:** Maintenance and cleanup functions (`expireStaleReservations` in `packages/commerce`; `expireStaleShippingQuotes`, `detectStaleShipments`, `listOpenNdrReminders`, `listRetryableShippingWebhooks`, `listPendingCodReconciliations` in `packages/shipping`) are implemented as callable functions, but no cron or queue worker triggers them automatically.

## 3. Authentication & Security
- **In-memory rate limiter:** `packages/auth/src/rate-limit.ts` uses `InMemoryRateLimiter` (per-process memory), which is not shared across multiple server instances (unlike Redis).
- **Missing auth flows:** Password reset (`password_reset_tokens`), email/SMS verification, MFA for platform administrators, and dedicated customer `/login` & `/register` UI pages are not yet implemented (customer login currently uses `POST /api/auth/login` directly).
- **Database-level RLS:** Tenant isolation is enforced in server-side Drizzle queries (`merchantId` scoping), not yet via PostgreSQL Row-Level Security (RLS) policies.

## 4. Commerce, Checkout & Inventory
- **Zero tax/discounts/shipping at checkout:** `packages/commerce/src/checkout/index.ts` sets `discountPaise`, `shippingPaise`, and `taxPaise` to `0`; shipping rate quotes are not yet attached to checkout totals prior to payment.
- **Single-pool product stock:** Stock (`stockQuantity`, `reservedQuantity`) is stored on `products` rather than separate per-warehouse inventory records.
- **No COD checkout flow in UI:** `POST /api/checkout` always creates prepaid `pending_payment` orders, even though `packages/shipping` supports COD collection tracking.

## 5. Payments & Financial Ledger
- **Live Cashfree & settlements not enabled:** `CashfreePaymentProvider` is implemented, but live Cashfree sandbox calls, Easy Split merchant KYC/onboarding, and actual merchant bank payouts (`settlements`) are not yet tested or enabled.
- **No refund API/UI route:** `initiateRefund` exists in `packages/payments/src/service.ts`, but no HTTP route or dashboard UI is wired to trigger refunds yet.
- **Application-level ledger immutability:** `ledger_entries` immutability is enforced in application code (`packages/ledger`) rather than via PostgreSQL `REVOKE UPDATE/DELETE` or database triggers.

## 6. Shipping & Logistics
- **Live Shiprocket sandbox untested:** `ShiprocketShippingProvider` is implemented, but has not been tested against live Shiprocket sandbox credentials (`SHIPPING_PROVIDER=mock` by default).
- **No reverse pickup / customer returns:** Forward shipments, NDR, and RTO tracking foundations exist, but customer-initiated return requests and reverse-pickup workflows are not implemented.
- **COD not posted to ledger:** `packages/shipping/src/cod.ts` tracks expected, collected, and remitted COD amounts, but remittance events do not yet write accounting entries into `packages/ledger`.

## 7. Indian Compliance & Marketplace Features
- **Tax & invoicing deferred:** GST/HSN calculation, Section 52 TCS, Section 194-O TDS, GSTR-8 reporting, and seller/platform PDF invoice generation are not yet implemented.
- **Privacy & marketplace operations deferred:** DPDP consent/deletion workflows, grievance officer complaint tracking, coupons/promotions, product reviews, and Meilisearch product search are not yet implemented.
