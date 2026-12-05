109a2f0 — docs(repo): add project instructions, README, architecture docs, and ADRs (docs/, README.md)

  
c9d1e3d — chore(infra): add gitignore, env template, and docker-compose setup (.gitignore, .env.example, infra/docker-compose.yml)

  
f491a47 — chore(workspace): initialize pnpm workspace and config package (package.json, pnpm-workspace.yaml, tsconfig.base.json, pnpm-lock.yaml, packages/config/)

  
4dded02 — feat(db): add Drizzle PostgreSQL schema, migrations, and seed script (packages/db/)

  
8c7541a — feat(tenancy): implement hostname resolution and isolation tests (packages/tenancy/)

  
09c9f8f — feat(web): add Next.js multi-tenant storefront and health API (apps/web/)

25330a0 — docs(repo): add commit history reference (docs/commits.md)

  
238997c — feat(db): extend schema for auth, merchant profiles, and products (packages/db/, pnpm-lock.yaml)

  
2418907 — feat(auth): add Argon2id hashing, sessions, rate limiter, and RBAC (packages/auth/)

  
a424858 — feat(tenancy): filter storefront queries by active product status (packages/tenancy/)

  
d39dcf2 — feat(admin): add auth APIs and platform owner merchant onboarding (apps/web/src/lib/, apps/web/src/components/, apps/web/src/app/api/auth/, apps/web/src/app/api/admin/, apps/web/src/app/admin/)

  
8e9565a — feat(dashboard): add merchant dashboard, product CRUD, and storefront detail (apps/web/src/app/api/dashboard/, apps/web/src/app/dashboard/, apps/web/src/app/products/, apps/web/src/app/page.tsx)

b04b868 — feat(db): add cart, order, and inventory reservation schemas (packages/db/, pnpm-lock.yaml)

  
fe88ae4 — feat(commerce): add cart, inventory, checkout, commission, and order services (packages/commerce/)

  
22ad1bd — feat(cart): add cart APIs, guest cart merge, and cart UI (apps/web/src/app/api/cart/, apps/web/src/app/cart/, apps/web/src/components/add-to-cart-button.tsx, storefront links)

  
0061454 — feat(checkout): add multi-merchant checkout, mock payment, and customer orders (apps/web/src/app/api/checkout/, apps/web/src/app/api/orders/, apps/web/src/app/checkout/, apps/web/src/app/orders/)

  
383ecdc — feat(dashboard): add merchant suborder management UI and APIs (apps/web/src/app/api/dashboard/orders/, apps/web/src/app/dashboard/orders/, commits.md)

52feb09 — chore(config): add payment provider environment configuration (.env.example, packages/config/src/index.ts)

  
413a420 — feat(db): add payment attempts, allocations, webhooks, refunds, and ledger tables (packages/db/, pnpm-lock.yaml)

  
b641db3 — feat(ledger): add immutable double-entry financial ledger package (packages/ledger/)

  
dd1d7c7 — feat(payments): add payment adapters, webhook processor, reconciliation, and tests (packages/payments/, packages/commerce/src/__tests__/commerce.test.ts)

  
48fa396 — feat(web): add payment APIs, webhooks, and admin/merchant ledger views (apps/web/, commits.md)

0ac8a04 — chore(config): add support and grievance officer env config (packages/config/src/index.ts, packages/auth/src/__tests__/auth.test.ts, limitations.md)

  
9b9c889 — feat(db): add promotions, reviews, notifications, and support schemas (packages/db/, pnpm-lock.yaml)

  
604c0ab — feat(promotions): add coupons package and integrate with checkout and ledger (packages/promotions/, packages/commerce/, packages/ledger/, packages/payments/)

  
dd30b99 — feat(reviews): add verified product reviews and moderation package (packages/reviews/)

  
78dc7c6 — feat(ops): add notifications outbox and customer support packages (packages/notifications/, packages/support/)

  
aac2b68 — feat(web): add Phase 6 APIs, customer/merchant/admin UI, and not-found page (apps/web/)

3c6186d — feat(tax): add Phase 7 GST tax engine, schema, seed, and checkout integration (40 files)

  
bb532ca — feat(web): add Phase 7 tax/invoicing APIs, admin/merchant tax UI, and shared components (39 files)

  
0e6e98c — feat(security): add Phase 8 rate limiting, security headers, health/ready, ledger reconciliation, job runner, and backup/DR docs (12 files)


90a36d2 — fix(bundling): use extensionless exports in config and ledger for Next.js (2 files)

59075d6 — feat(ui): define e-commerce design system tokens and documentation (3 files)

5ac3f6f — feat(ui): update root layout, light theme tokens, and console shell (apps/web/)

782434f — feat(admin): redesign platform admin console pages (apps/web/src/app/admin/)

cb624ac — feat(dashboard): redesign merchant workspace pages (apps/web/src/app/dashboard/)

1946c91 — feat(storefront): redesign marketplace, cart, checkout, and account pages (apps/web/)

5bd2458 — docs(repo): update commit log documentation (docs/commits.md)

b15d523 — update env (.env.example)
