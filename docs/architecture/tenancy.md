# Multi-Tenant Domain & Storefront Resolution

## Overview

The platform serves two storefront modes from the same Next.js application (`apps/web`):

1. **Central Marketplace:** `ROOT_DOMAIN` (e.g., `localhost:3000` locally, configurable domain in production) and `www.<ROOT_DOMAIN>`.
2. **Independent Merchant Storefront:** `<slug>.<ROOT_DOMAIN>` (e.g., `merchant1.localhost:3000`) or a verified custom domain.

## Resolution Flow

1. Incoming request `Host` header (or `x-forwarded-host` when behind a trusted proxy) is normalized (lowercased, port stripped or matched against configured `ROOT_DOMAIN`).
2. `packages/tenancy` checks:
   - Is the host the root marketplace domain (`ROOT_DOMAIN` or `www.<ROOT_DOMAIN>`)? -> **Marketplace Context** (`mode: 'marketplace'`).
   - Is the host a reserved subdomain (`admin`, `api`, `dashboard`, `app`, `auth`, `mail`, `support`, `static`, `assets`, `www`)? -> **Reserved / Not a Merchant Storefront**.
   - Otherwise, look up the hostname or subdomain slug in `merchant_domains` joined with `merchants` (requiring `merchant_domains.is_verified = true` and `merchants.status = 'APPROVED'`).
3. If no verified, approved merchant matches, return `404` (storefront not found).
4. Tenant context is always resolved **server-side** from the database—never from client-supplied headers, query params, or request bodies.

## Data Isolation Rules

- Every merchant-owned table carries `merchant_id` (`UUID NOT NULL REFERENCES merchants(id)`).
- Queries for merchant-owned resources must always include `eq(table.merchantId, tenant.merchantId)`.
- Storefront routes only expose data belonging to the resolved `merchantId`.
