# Developer & Maintainer Guide

Welcome to the multi-tenant, multi-vendor e-commerce platform monorepo.

## 1. Architecture Overview
- **`apps/web`**: Next.js 15 App Router frontend + API routes (Storefront, Merchant Dashboard `/dashboard`, Platform Admin `/admin`).
- **Domain Packages (`packages/*`)**:
  - `@ecommerce/db`: Drizzle ORM schemas, PostgreSQL client, migrations (`packages/db/drizzle`), and seed script.
  - `@ecommerce/auth`: Argon2id password hashing, SHA-256 hashed sessions, RBAC (`assertPlatformOwner`, `assertMerchantAccess`), and `RateLimiter` (`InMemoryRateLimiter` / `UpstashRedisRestRateLimiter`).
  - `@ecommerce/tenancy`: Multi-merchant storefronts and custom domain resolution.
  - `@ecommerce/commerce`: Cart, inventory reservations, multi-merchant checkout, and order snapshots.
  - `@ecommerce/payments`: Provider-independent payment orchestration (Mock + Cashfree sandbox) and idempotent webhooks.
  - `@ecommerce/ledger`: Immutable double-entry financial ledger and read-only `runLedgerReconciliationReport`.
  - `@ecommerce/shipping`: Provider-independent shipping (Mock + Shiprocket sandbox), AWB/labels, NDR/RTO, and COD tracking.
  - `@ecommerce/promotions`: Platform-funded and merchant-funded coupons & redemptions.
  - `@ecommerce/tax`: Indian GST engine, sequential invoices/credit notes, PDF generation, TCS/TDS, and draft reports.
  - `@ecommerce/notifications` & `@ecommerce/support` & `@ecommerce/reviews`: Outbox notifications, support tickets with private internal notes, and verified product reviews.
  - `@ecommerce/config`: Environment validation, `JobRunner`, and structured logging/metrics (`observability.ts`).

## 2. Local Development Setup
1. Copy `.env.example` to `.env`.
2. Start PostgreSQL (`localhost:55432`) and Redis (`localhost:6379`) via Docker Compose:
   ```bash
   docker compose up -d
   ```
3. Install dependencies, migrate, and seed:
   ```bash
   pnpm install
   pnpm db:migrate
   pnpm db:seed
   ```
4. Run development server, typecheck, and tests:
   ```bash
   pnpm --filter @ecommerce/web dev
   pnpm typecheck
   pnpm test
   ```
5. Verify local backup & restore:
   ```powershell
   pwsh -File scripts/backup-restore.ps1
   ```

## 3. Core Engineering & UI Standards
- **Money:** Always store and calculate in **integer paise**; format with `en-IN` (`₹`).
- **Tenant Isolation:** Derive `merchantId` and `customerId` strictly from authenticated server-side sessions.
- **Design System:** Follow [apps/web/DESIGN_SYSTEM.md](apps/web/DESIGN_SYSTEM.md) and [apps/web/src/app/globals.css](apps/web/src/app/globals.css). Never hardcode colors.

---

## 4. What Is Left to Implement (Phase 9+ & Production Go-Live)
1. **Cloudflare Workers Runtime Adaptations:**
   - Swap `postgres` TCP driver in `packages/db` to Cloudflare Hyperdrive (or HTTP/WebSocket driver).
   - Replace native `argon2` in `packages/auth` with a Workers-compatible hashing strategy (e.g., Argon2 WASM, Web Crypto PBKDF2, or dedicated auth service).
   - Bind Cloudflare R2 (`R2Bucket`) behind the storage interface for invoice PDFs and product media.
   - Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for distributed rate limiting.
2. **Production Build & Deployment:**
   - Run `pnpm build` in CI/CD (Linux/macOS or non-sandboxed Windows host) and deploy to Cloudflare Workers.
   - Provision Cloudflare for SaaS custom merchant domains.
3. **Live Provider & Statutory Integrations:**
   - Activate live Cashfree payments and live Shiprocket shipping credentials.
   - Obtain Indian Chartered Accountant (CA) sign-off on HSN/SAC mappings, TCS (Sec 52), and TDS (Sec 194-O) rules.
   - Integrate E-Invoicing (IRN) and E-Way Bill generation if/when turnover crosses statutory thresholds.
