# AGENTS.md

Operating manual for coding agents working in this repository.

## 1. Architecture & Repo Layout

Multi-tenant, multi-vendor e-commerce SaaS modular monolith (`pnpm` workspace + Next.js 15 + Drizzle ORM + PostgreSQL).

```text
apps/
  web/                Next.js 15 App Router (Storefront, /dashboard, /admin, /api/*)
packages/
  auth/               Argon2id passwords, SHA-256 sessions, RBAC, RateLimiter
  commerce/           Cart, inventory reservations, multi-merchant checkout, orders
  config/             Env validation, JobRunner, structured logging & metrics
  db/                 Drizzle ORM schemas, migrations (drizzle/), and seed.ts
  ledger/             Immutable double-entry ledger & runLedgerReconciliationReport
  notifications/      Transactional outbox & preferences
  payments/           Provider-independent payments (Mock + Cashfree sandbox)
  promotions/         Platform-funded & merchant-funded coupons
  reviews/            Verified-purchase product reviews
  shipping/           Provider-independent shipping (Mock + Shiprocket sandbox)
  support/            Support tickets, internal notes, status history
  tax/                Indian GST engine, invoices, credit notes, PDFs, TCS/TDS
  tenancy/            Merchant storefronts & custom domain resolution
```

See [docs.md](docs.md) for maintainer details and [docs/limitations.md](docs/limitations.md) for deferred Phase 9+ items.

## 2. Commands & Local Setup

- **Package manager:** Always use `pnpm` (never `npm` or `yarn`).
- **Database:** Local Docker Compose PostgreSQL runs on **`localhost:55432`** (not `5432`), Redis on `localhost:6379`.

```bash
docker compose up -d
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm --filter @ecommerce/web dev
```

## 3. Testing & Validation

Always run after code changes:

```bash
pnpm typecheck
pnpm test
```

- Run a single package's tests: `pnpm --filter @ecommerce/<pkg> test`
- Schema changes: `pnpm db:generate && pnpm db:migrate`
- Backup/restore check: `pwsh -File scripts/backup-restore.ps1`

## 4. Hard Rules (Dos & Don'ts)

- **ALWAYS** store and calculate money in **integer paise** (`number` / `integer`). **NEVER** use floating-point arithmetic for currency.
- **ALWAYS** derive `merchantId` and `customerId` from authenticated server-side sessions (`requireApiMerchant()`, `requireApiCustomer()`, `requireApiPlatformOwner()`). **NEVER** trust client-supplied tenant or role IDs.
- **ALWAYS** use `apps/web/DESIGN_SYSTEM.md` and CSS variables in `apps/web/src/app/globals.css`. **NEVER** hardcode colors in components.
- **ALWAYS** use extensionless relative exports in `packages/*/src/index.ts` (e.g. `export * from './jobs'`, not `'./jobs.js'`) so Next.js's Webpack bundler resolves them.
- **ALWAYS** guard Drizzle `.returning()` destructuring (`const [row] = ...returning(); if (!row) throw new Error(...)`) to satisfy `noUncheckedIndexedAccess`.
- **NEVER** mutate or delete `ledger_entries`; post balanced reversal journals instead.
- **NEVER** claim generated GST/TCS/TDS reports are legally filed returns; always preserve `DRAFT_REPORT_DISCLAIMER`.

## 5. Security & Error Handling

- Route handlers must wrap logic in `try { ... } catch (err) { return handleApiError(err); }`.
- Never log or return passwords, session tokens, API secrets, raw PANs, or SQL/stack traces.
- Use `createRateLimiter` from `@ecommerce/auth` for auth, checkout, payment, coupon, and webhook endpoints.

## 6. Git & PR Workflow

- Follow [CONTRIBUTING.md](CONTRIBUTING.md) and [Conventional Commits](https://www.conventionalcommits.org/) (`feat(scope): ...`, `fix(scope): ...`).
- Keep commits small, focused, and verified with `pnpm typecheck` and `pnpm test`.
