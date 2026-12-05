# Multi-Tenant White-Label E-Commerce SaaS

A multi-tenant, multi-vendor, white-label e-commerce SaaS platform built with a **custom modular monolith** architecture, **Next.js + TypeScript**, **Drizzle ORM + PostgreSQL**, and **local-first development** targeting **Cloudflare Workers** in production.

See [docs/Agents.md](docs/Agents.md) for the complete engineering reference and rules.

## Current Workspace Structure

```text
apps/
  web/                  # Next.js storefront + merchant dashboard (Phase 1)
packages/
  config/               # Environment validation & domain/platform config
  db/                   # Drizzle ORM schema, client, migrations & seeds
  tenancy/              # Hostname-based merchant & domain resolution
infra/
  docker-compose.yml    # Local PostgreSQL, Redis, Meilisearch, MinIO
docs/
  Agents.md             # Primary engineering reference
  architecture/         # Architecture docs
  decisions/            # Architecture Decision Records (ADRs)
```

## Prerequisites

- **Node.js** >= 22 LTS
- **pnpm** >= 10
- **Docker** & **Docker Compose**

## Local Development Setup

1. **Copy environment variables:**
   ```bash
   cp .env.example .env
   ```

2. **Start local infrastructure (PostgreSQL + Redis):**
   ```bash
   docker compose -f infra/docker-compose.yml up -d
   ```
   *(Optional: pass `--profile full` to also start Meilisearch and MinIO.)*

3. **Install dependencies:**
   ```bash
   pnpm install
   ```

4. **Run database migrations & seed:**
   ```bash
   pnpm db:migrate
   pnpm db:seed
   ```

5. **Start the development server:**
   ```bash
   pnpm dev
   ```

6. **Test multi-tenant hostname resolution locally:**
   - Central Marketplace: `http://localhost:3000`
   - Merchant 1 Storefront: `http://merchant1.localhost:3000`
   - Merchant 2 Storefront: `http://merchant2.localhost:3000`

## Quality Checks

```bash
pnpm typecheck
pnpm test
pnpm build
```
