# Known Limitations & Deferred Work (Phases 1–6)

> **Reference:** Current technical and functional limitations as of Phase 6 implementation (`notifications`, `promotions`, `reviews`, `support`). See [Agents.md](Agents.md) for target production requirements.

## 1. Current Phase Status (Phase 6 — Uncommitted)
- **Phase 6 in working tree:** `packages/notifications`, `packages/promotions`, `packages/reviews`, `packages/support`, `packages/db/drizzle/0005_majestic_phil_sheldon.sql`, and the corresponding `apps/web` API/UI routes are currently uncommitted in the working tree.
- **Role separation for Support Staff:** `packages/auth` and `/admin/support` currently authorize `PLATFORM_OWNER`; a dedicated `PLATFORM_SUPPORT_STAFF` role with restricted non-financial permissions (as specified in `Agents.md` §2.1) is not yet separated.

## 2. Infrastructure & Deployment
- **Local-only runtime:** The platform runs on local Next.js + Docker Compose (`postgres` mapped to host port `55432` to avoid host `5432` conflict, `redis`). Cloudflare Workers (`wrangler.jsonc`), Cloudflare Queues, Cloudflare for SaaS custom domains, Meilisearch, and MinIO are not yet wired.
- **Local image storage:** `apps/web/src/lib/storage.ts` uses `LocalDevImageStorageAdapter` writing to `public/uploads/<merchantId>/` rather than Cloudflare R2.
- **No scheduled job runner:** Maintenance, outbox, and reconciliation functions (`expireStaleReservations` in `packages/commerce`; `expireStaleShippingQuotes`, `detectStaleShipments`, `listOpenNdrReminders`, `listRetryableShippingWebhooks`, `listPendingCodReconciliations` in `packages/shipping`; `processNotificationOutbox` in `packages/notifications`) are implemented as callable functions, but no cron or queue worker triggers them automatically.

## 3. Authentication & Security
- **In-memory rate limiter:** `packages/auth/src/rate-limit.ts` uses `InMemoryRateLimiter` (per-process memory), which is not shared across multiple server instances (unlike Redis).
- **Missing auth flows:** Password reset (`password_reset_tokens`), email/SMS verification, MFA for platform administrators, and dedicated customer `/login` & `/register` UI pages are not yet implemented (customer login currently uses `POST /api/auth/login` directly).
- **Database-level RLS:** Tenant isolation is enforced in server-side Drizzle queries (`merchantId` scoping), not yet via PostgreSQL Row-Level Security (RLS) policies.

## 4. Commerce, Promotions, Checkout & Inventory
- **Zero tax and pre-payment shipping at checkout:** Coupons and platform/merchant-funded discounts are integrated into `packages/commerce/src/checkout/index.ts`, while `taxPaise` and pre-payment `shippingPaise` still default to `0` (shipping rates/shipments are created per suborder after payment).
- **Advanced promotion types deferred:** Coupon codes (percentage/fixed, platform/merchant-funded) are supported; automatic category offers, bundles/BOGO, referral promos, and loyalty points are not yet implemented.
- **Single-pool product stock:** Stock (`stockQuantity`, `reservedQuantity`) is stored on `products` rather than separate per-warehouse inventory records.
- **No COD checkout flow in UI:** `POST /api/checkout` creates prepaid `pending_payment` orders, even though `packages/shipping` supports COD collection tracking.

## 5. Payments & Financial Ledger
- **Live Cashfree & settlements not enabled:** `CashfreePaymentProvider` is implemented, but live Cashfree sandbox calls, Easy Split merchant KYC/onboarding, and actual merchant bank payouts (`settlements`) are not yet tested or enabled.
- **No refund API/UI route:** `initiateRefund` exists in `packages/payments/src/service.ts`, but no HTTP route or dashboard UI is wired to trigger refunds yet.
- **Application-level ledger immutability:** `ledger_entries` immutability is enforced in application code (`packages/ledger`) rather than via PostgreSQL `REVOKE UPDATE/DELETE` or database triggers.

## 6. Shipping & Logistics
- **Live Shiprocket sandbox untested:** `ShiprocketShippingProvider` is implemented, but has not been tested against live Shiprocket sandbox credentials (`SHIPPING_PROVIDER=mock` by default).
- **No reverse pickup / customer returns:** Forward shipments, NDR, and RTO tracking foundations exist, but customer-initiated return requests and reverse-pickup workflows are not implemented.
- **COD not posted to ledger:** `packages/shipping/src/cod.ts` tracks expected, collected, and remitted COD amounts, but remittance events do not yet write accounting entries into `packages/ledger`.

## 7. Notifications, Reviews & Support (Phase 6)
- **Mock email & no SMS/WhatsApp:** `packages/notifications` uses `MockEmailProviderAdapter` (no-op); real SMTP/Resend/SES, SMS, and WhatsApp adapters are not yet wired.
- **Reviews scope:** Verified-purchase reviews, editing, and aggregations are implemented, but review image uploads, helpfulness voting, and merchant public replies are not yet implemented.
- **Support & grievances:** Ticket creation, public/internal messaging, and status history exist, but file attachments and automated statutory SLA escalation/deadline alerts are not yet implemented.

## 8. Indian Compliance & Search
- **Tax & invoicing deferred:** GST/HSN calculation, Section 52 TCS, Section 194-O TDS, GSTR-8 reporting, and seller/platform PDF invoice generation are not yet implemented.
- **DPDP & search deferred:** Full DPDP data export/deletion workflows and Meilisearch product/merchant search indexing are not yet implemented.
