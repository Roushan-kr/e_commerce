# ADR-001: Commerce Engine — Custom Modular Monolith

**Status:** Accepted  
**Date:** 2026-12-05

## Context

`AGENTS.md` requires evaluating Medusa v2 + Mercur against a custom modular monolith before committing to the commerce architecture, with priorities of fast development, simple operations, local-first development, low infrastructure cost, and Cloudflare Workers compatibility.

## Decision

Build a **custom modular monolith** in a `pnpm` workspace instead of adopting Medusa v2 + Mercur.

## Rationale

- **Operations & Cost:** Avoids running and maintaining a separate Node.js Medusa server alongside the Next.js application.
- **Cloudflare Workers Compatibility:** Keeps the core application compatible with Workers/Edge-friendly TypeScript libraries.
- **Simplicity:** Implements only the commerce capabilities required by our multi-tenant marketplace and white-label storefronts without fighting an external engine's data model or enterprise assumptions.
- **Extractability:** Module boundaries (`packages/db`, `packages/tenancy`, `packages/commerce`, etc.) remain clean so individual modules can be extracted later if scale requires it.

## Alternatives Considered

- **Medusa v2 + Mercur:** Rich out-of-the-box commerce primitives, but introduces a separate Node.js runtime, higher operational overhead, and coupling to Medusa's internal schema/extension model.
