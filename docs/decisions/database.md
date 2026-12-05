# ADR-002: Database & ORM — PostgreSQL + Drizzle ORM

**Status:** Accepted  
**Date:** 2026-12-05

## Context

The platform requires a relational transactional source of truth with UUID primary keys, explicit foreign keys, integer paise monetary storage, PostgreSQL Row-Level Security (RLS) support, and Cloudflare Workers compatibility.

## Decision

Use **PostgreSQL 16** with **Drizzle ORM** (`drizzle-orm` + `postgres` / `drizzle-kit`).

## Rationale

- **Cloudflare Workers Alignment:** Drizzle is lightweight with minimal runtime overhead compared to Prisma's binary/query engine.
- **SQL-Oriented:** Makes transactions, explicit `merchant_id` scoping, constraints, and future RLS policies straightforward.
- **Migrations:** `drizzle-kit` generates reviewable SQL migrations without hidden runtime magic.
- **Local-First:** Runs against standard PostgreSQL in Docker Compose (`infra/docker-compose.yml`), with no required managed-cloud dependency.
