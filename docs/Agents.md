# AGENTS.md — Multi-Tenant White-Label E-Commerce SaaS

> **Purpose:** This document is the primary project instruction and engineering reference for AI coding agents and human developers working on this repository.
>
> Every agent must read this document before modifying the codebase. Follow its architectural boundaries, development priorities, security requirements, and implementation conventions. Do not introduce major architectural changes without documenting and justifying them.

**Project type:** Multi-tenant, multi-vendor, white-label e-commerce SaaS  
**Primary market:** India  
**Primary domain:** `mystore.in` (replace with the actual configured domain)  
**Frontend:** Next.js + TypeScript  
**Deployment:** Cloudflare Workers  
**Database:** PostgreSQL  
**Architecture:** Modular monolith with provider-independent integration adapters

---

# 1. Project Overview

## 1.1 What We Are Building

We are building a multi-tenant e-commerce SaaS platform that allows independent merchants, shop owners, brands, and businesses to create and manage their own online stores using our infrastructure.

The platform provides two primary shopping experiences:

1. **Central Marketplace:** Customers can discover and purchase products from multiple registered merchants through our main website.
2. **Independent White-Label Stores:** Each merchant receives an independent storefront with their own branding, products, prices, promotions, and store configuration.

Merchants should not need to build, deploy, or maintain their own e-commerce infrastructure.

Our platform handles:

- Store creation and management.
- Product catalogues.
- Inventory management.
- Customer storefronts.
- Shopping carts and checkout.
- Payments and merchant settlements.
- Shipping and logistics.
- Order management.
- Returns and refunds.
- Coupons and promotions.
- Analytics and reporting.
- Merchant onboarding and verification.
- Custom domains and subdomains.

The platform earns revenue through configurable transaction commissions, subscriptions, and premium features.

## 1.2 Core Business Model

We operate a marketplace and commerce infrastructure platform.

Merchants are the sellers of their respective products. Our platform provides the infrastructure, marketplace discovery, payment orchestration, order management, and operational tooling.

**Payment model: Platform-managed payments**

Customers pay through an approved payment aggregation and marketplace settlement arrangement. The platform maintains order allocations, commissions, financial records, and reconciliation information.

An authorised payment provider handles regulated payment collection and merchant settlement according to the approved arrangement.

The platform must never assume that it can freely collect and distribute merchant funds through an ordinary company bank account.

## 1.3 Product Principles

All development decisions should follow these principles:

1. Multi-tenancy is fundamental, not an additional feature.
2. Merchant data must remain isolated.
3. Marketplace and merchant storefronts share commerce infrastructure.
4. Every merchant owns their product catalogue and inventory.
5. Financial records must be auditable.
6. Payment and shipping providers must be replaceable.
7. Storefronts must be independently brandable.
8. The application must support growth without requiring a separate deployment per merchant.
9. Prefer established open-source components over rebuilding mature commerce functionality.
10. Security, correctness, and maintainability take priority over development speed.

---

# 2. Product Architecture

## 2.1 User Types

The platform supports the following user categories.

### Platform Owner / Super Admin

Responsible for the entire SaaS platform.

Permissions include:

- Manage merchants.
- Approve or reject merchant registrations.
- Suspend stores.
- Manage subscriptions and plans.
- Configure commission policies.
- Manage platform-wide promotions.
- Configure integrations.
- View platform-wide analytics.
- Manage disputes and grievances.
- Access audit logs.
- Manage platform configuration.

### Merchant / Store Owner

Owns an independent store.

Permissions include:

- Manage store profile and branding.
- Add and update products.
- Manage inventory.
- Manage warehouse and pickup addresses.
- Manage prices and discounts.
- Manage orders.
- Process cancellations and returns.
- Configure shipping preferences.
- View sales and analytics.
- Manage store employees.
- Configure customer-facing policies.
- View settlements and financial reports.

### Merchant Staff

Merchant employees with restricted permissions.

Example roles:

- Store Manager.
- Inventory Manager.
- Order Manager.
- Marketing Manager.
- Customer Support.

### Customer

Can:

- Browse the marketplace.
- Browse merchant stores.
- Search products.
- Add products to carts.
- Place orders.
- Pay using supported payment methods.
- Track deliveries.
- Request returns and refunds.
- Submit reviews.
- Manage addresses and profile information.

### Platform Support Staff

Can handle customer grievances, merchant support, order disputes, and operational issues according to assigned permissions.

Support staff must not automatically receive unrestricted financial or merchant administration access.

---

# 3. Storefront Architecture

## 3.1 Two Storefront Types

### Central Marketplace

Example:

`https://mystore.in`

Displays products from all approved merchants.

Features:

- Global product discovery.
- Merchant filtering.
- Category browsing.
- Product search.
- Marketplace promotions.
- Merchant profiles.
- Unified customer accounts.
- Multi-merchant cart.
- Unified checkout.
- Parent order and merchant suborders.

### Independent Merchant Storefront

Example:

`https://nike.mystore.in`

Displays only products belonging to Nike.

Features:

- Merchant-specific branding.
- Custom logo and colours.
- Custom homepage.
- Merchant product catalogue.
- Merchant-specific offers.
- Merchant policies.
- Merchant contact information.
- Merchant-specific SEO.
- Independent customer shopping experience.

Both storefronts must use the same underlying product, inventory, order, and checkout infrastructure.

## 3.2 Domain Architecture

The platform must support:

| Domain | Purpose |
|---|---|
| `mystore.in` | Central marketplace |
| `www.mystore.in` | Main website redirect |
| `admin.mystore.in` | Platform administration |
| `nike.mystore.in` | Merchant storefront |
| `adidas.mystore.in` | Merchant storefront |
| `api.mystore.in` | API, if independently hosted |
| `custommerchant.in` | Merchant-owned custom domain |

### Subdomain Provisioning

Use Cloudflare wildcard DNS.

Required infrastructure:

- Wildcard DNS record: `*.mystore.in`
- Proxied DNS.
- Active Cloudflare SSL certificate.
- Wildcard Worker route.
- Next.js hostname resolver.
- Merchant-domain database mapping.

Merchant registration must not require a separate DNS record or Worker deployment.

When a merchant creates a store:

1. Validate the requested slug.
2. Check reserved words.
3. Check hostname uniqueness.
4. Create the merchant store.
5. Create its domain mapping.
6. Activate the subdomain.
7. Return the store URL.

### Reserved Hostnames

Prevent merchants from using reserved subdomains, including:

- www
- admin
- api
- dashboard
- app
- auth
- mail
- support
- static
- assets

Keep the reserved hostname list in a central configuration module.

### Custom Domains

Custom merchant-owned domains are a planned feature.

Use Cloudflare for SaaS Custom Hostnames.

Required workflow:

1. Merchant submits a domain.
2. Backend creates a custom hostname request.
3. Merchant receives DNS verification instructions.
4. Ownership is verified.
5. SSL certificate is provisioned.
6. Domain becomes active after successful validation.
7. Domain is associated with the correct merchant.

Never activate an unverified custom domain.

---

# 4. Technology Stack

The following is the preferred stack. Do not introduce replacements without evaluating their architectural impact.

| Layer | Technology |
|---|---|
| Frontend | Next.js |
| Language | TypeScript |
| UI | Tailwind CSS |
| Components | shadcn/ui or equivalent |
| Commerce engine | Medusa v2 evaluation |
| Marketplace reference | Mercur evaluation |
| Database | PostgreSQL |
| ORM | Prisma or Drizzle |
| Cache | Redis |
| Object storage | Cloudflare R2 |
| Application hosting | Cloudflare Workers |
| Background jobs | Cloudflare Queues |
| Search | Meilisearch or equivalent |
| Payment provider | Cashfree Easy Split evaluation |
| Logistics provider | Shiprocket |
| DNS | Cloudflare |
| Monitoring | Sentry or equivalent |
| Version control | Git |
| Package manager | pnpm |

## 4.1 Commerce Engine Selection

Evaluate these projects before implementing commerce functionality from scratch.

### Medusa

Repository: https://github.com/medusajs/medusa

Potential use:

- Product management.
- Variants.
- Inventory.
- Carts.
- Orders.
- Promotions.
- Payment integrations.
- Shipping integrations.

### Mercur

Repository: https://github.com/Grolabs-LLC/medusa-mercur-Marketplace

Potential use:

- Marketplace functionality.
- Vendor management.
- Merchant dashboards.
- Commission handling.

### Selection Requirements

Before selecting a commerce engine, verify:

- Current maintenance status.
- Licence and commercial usage rights.
- Compatibility with the selected version.
- Marketplace capabilities.
- Multi-tenant isolation.
- Order splitting.
- Inventory behaviour.
- Payment provider compatibility.
- Extension architecture.
- Runtime compatibility.
- Enterprise-only dependencies.

Do not assume a demo repository is production-ready.

Do not copy an entire marketplace implementation without understanding its data model and payment architecture.

**Decision:** Document the selected commerce engine in `docs/decisions/commerce-engine.md`.

---

# 5. Architecture and Application Structure

## 5.1 Architectural Style

Start with a modular monolith.

Do not introduce microservices merely for architectural appearance.

Each module should have:

- A clear responsibility.
- Defined interfaces.
- Controlled database access.
- Independent business logic.
- Explicit integration boundaries.
- Testable service methods.

External integrations must not be deeply coupled to business logic.

For example, the order service should not depend directly on Cashfree-specific request structures.

## 5.2 Proposed Repository Structure

Use a pnpm workspace monorepo.

```text
commerce-platform/
│
├── apps/
│   ├── storefront/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   └── proxy.ts
│   │
│   ├── admin/
│   │   ├── app/
│   │   ├── components/
│   │   └── features/
│   │
│   ├── merchant-dashboard/
│   │   ├── app/
│   │   ├── components/
│   │   └── features/
│   │
│   └── commerce-api/
│
├── packages/
│   ├── database/
│   ├── auth/
│   ├── tenancy/
│   ├── domain-resolver/
│   ├── merchant/
│   ├── catalogue/
│   ├── inventory/
│   ├── cart/
│   ├── checkout/
│   ├── orders/
│   ├── payments/
│   ├── ledger/
│   ├── shipping/
│   ├── promotions/
│   ├── taxation/
│   ├── notifications/
│   ├── analytics/
│   ├── ui/
│   ├── validation/
│   └── shared/
│
├── integrations/
│   ├── payments/
│   │   ├── cashfree/
│   │   └── interfaces/
│   │
│   ├── shipping/
│   │   ├── shiprocket/
│   │   └── interfaces/
│   │
│   ├── cloudflare/
│   └── storage/
│
├── infrastructure/
│   ├── cloudflare/
│   ├── docker/
│   └── database/
│
├── scripts/
│
├── tests/
│   ├── integration/
│   ├── e2e/
│   ├── security/
│   └── fixtures/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── integrations/
│   ├── compliance/
│   ├── deployment/
│   └── api/
│
├── .github/
│   └── workflows/
│
├── .env.example
├── .gitignore
├── AGENTS.md
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

This is the target structure, not a requirement to create every directory immediately.

Adapt the structure to the actual selected commerce engine. Avoid duplicating functionality already provided by the engine.

---

# 6. Multi-Tenancy Rules

Multi-tenancy is one of the most critical parts of the system.

## 6.1 Tenant Ownership

Merchant-owned resources must be associated with the correct merchant.

Examples:

- Products.
- Variants.
- Inventory.
- Warehouses.
- Orders.
- Promotions.
- Store settings.
- Shipping settings.
- Payment configuration.
- Merchant staff.
- Merchant analytics.

Use explicit tenant ownership and relationships.

## 6.2 Tenant Resolution

Resolve the merchant through the incoming hostname.

Example:

```text
nike.mystore.in
      |
      v
Hostname resolver
      |
      v
merchant_domains
      |
      v
merchant_id
      |
      v
Store configuration
      |
      v
Nike storefront
```

The hostname resolver must validate the hostname against the database.

Never trust a client-provided merchant ID or slug.

Headers added by Next.js proxy are request-routing context, not authentication credentials. Strip untrusted client-supplied tenant headers and independently enforce tenant authorization in the backend.

## 6.3 Database Isolation

Requirements:

- Every tenant-owned query must be scoped.
- Use foreign-key constraints.
- Use PostgreSQL Row-Level Security where appropriate.
- Test tenant isolation.
- Never rely exclusively on frontend filtering.
- Platform-admin access must be explicit.
- Merchant staff access must follow their assigned permissions.

Example:

```typescript
// Incorrect
const product = await db.product.findUnique({
  where: { id: productId },
});

// Correct
const product = await db.product.findFirst({
  where: {
    id: productId,
    merchantId: currentMerchantId,
  },
});
```

Tenant context must come from authenticated, verified server-side context.

---

# 7. Commerce Modules

## 7.1 Merchant Management

Responsibilities:

- Registration.
- Business profiles.
- KYC workflow.
- GST information.
- Bank account verification.
- Seller agreements.
- Merchant approval.
- Suspension and termination.
- Store configuration.
- Staff management.

Merchant states:

```text
REGISTERED
KYC_PENDING
DOCUMENTS_PENDING
PAYMENT_ONBOARDING
UNDER_REVIEW
APPROVED
SUSPENDED
REJECTED
TERMINATED
```

A merchant must not be able to sell until required platform and payment-provider approvals are complete.

## 7.2 Catalogue Management

Support:

- Products.
- Variants.
- Categories.
- Collections.
- Attributes.
- SKUs.
- Product images.
- Videos.
- Product descriptions.
- Product pricing.
- Compare-at prices.
- Sale prices.
- Product availability.
- SEO metadata.
- Bulk imports.
- Product moderation.

Product data belongs to its merchant.

## 7.3 Inventory Management

Separate product records from stock records.

Inventory should support:

- Multiple warehouses.
- Multiple pickup locations.
- Available quantity.
- Reserved quantity.
- Damaged quantity.
- Stock movements.
- Low-stock alerts.
- Stock adjustments.
- Inventory history.
- Reservation expiry.

Stock must be updated transactionally.

Never allow two concurrent checkouts to reserve the same final unit.

## 7.4 Shopping Cart

Support:

- Guest carts.
- Authenticated customer carts.
- Cart persistence.
- Multiple merchants.
- Variant selection.
- Quantity changes.
- Coupons.
- Shipping calculations.
- Cart validation.
- Inventory availability.

A multi-merchant cart must be split into merchant-specific order groups during checkout.

## 7.5 Orders

Use a parent-order and suborder model.

Example:

```text
Parent Order
  ├── Merchant A Suborder
  ├── Merchant B Suborder
  └── Merchant C Suborder
```

The parent order provides the customer's unified shopping experience.

Each suborder has:

- Merchant ownership.
- Items.
- Shipping.
- Invoice.
- Fulfilment status.
- Refunds.
- Returns.
- Settlement allocation.

Merchants must only access their own suborders.

## 7.6 Promotions

Support:

- Percentage discounts.
- Fixed discounts.
- Merchant coupons.
- Platform coupons.
- First-order offers.
- Category offers.
- Bundles.
- Free shipping.
- Referral promotions.
- Payment-method offers.

Every discount must have an explicit funding owner.

Do not accidentally deduct platform-funded promotions from merchant earnings.

Store the applied discount allocation on the order. Historical orders must not change when a promotion is edited.

---

# 8. Payment Architecture

## 8.1 Business Model

Use an approved marketplace payment collection and settlement arrangement.

Initial provider candidate:

**Cashfree Easy Split**

Documentation:

https://www.cashfree.com/docs/api-reference/payments/latest/split/easy-split-overview

The provider must confirm that the proposed marketplace arrangement, merchant onboarding, split payments, refunds, and settlement flows are supported.

Do not assume provider approval.

## 8.2 Payment Adapter

Use a provider-independent interface.

Conceptual interface:

```typescript
interface PaymentProvider {
  createPayment(input: CreatePaymentInput): Promise<PaymentResult>;

  verifyPayment(input: VerifyPaymentInput): Promise<PaymentVerification>;

  processRefund(input: RefundInput): Promise<RefundResult>;

  processWebhook(input: WebhookInput): Promise<WebhookResult>;

  getSettlement(input: SettlementInput): Promise<SettlementResult>;
}
```

Adapt methods to the actual provider's supported API.

Do not expose provider-specific types throughout the application.

## 8.3 Payment Requirements

- UPI.
- Cards.
- Net banking.
- Supported wallets.
- Payment links where appropriate.
- Payment verification.
- Webhook processing.
- Partial refunds.
- Full refunds.
- Multi-merchant allocations.
- Settlement reconciliation.
- Failed-payment recovery.
- COD reconciliation.

Payment methods must be based on actual provider availability and merchant eligibility.

## 8.4 Financial Ledger

Implement an immutable double-entry ledger.

Minimum tables:

```text
ledger_accounts
ledger_entries
payment_allocations
merchant_payables
platform_commissions
settlements
refunds
tax_records
```

Rules:

- Every journal transaction must balance.
- Historical ledger entries cannot be edited.
- Use compensating entries for reversals.
- Store gateway references.
- Support reconciliation.
- Keep transaction currency explicit.
- Use integer paise for INR monetary values.
- Never use JavaScript floating-point arithmetic for money.

Example:

```text
₹1,000 customer collection

Customer collection clearing     DR  100000
Merchant payable                 CR   90000
Platform commission payable      CR   10000
```

Amounts are in paise.

## 8.5 Webhook Security

Every payment webhook must:

1. Verify the provider signature using the documented method.
2. Validate the event and transaction references.
3. Persist the raw event securely.
4. Handle duplicate events idempotently.
5. Validate amount and currency.
6. Update payment state transactionally.
7. Queue downstream operations.
8. Support retry and reconciliation.

Never trust browser redirects as payment confirmation.

---

# 9. Indian Compliance Requirements

Compliance must be part of the product architecture, not an afterthought.

The following are engineering requirements subject to legal and tax review.

## 9.1 GST

Support:

- Seller GSTIN.
- Seller registration status.
- HSN information.
- GST rates.
- Taxable values.
- Intra-state and inter-state transactions.
- GST invoices.
- Credit notes.
- Returns.
- Applicable e-commerce operator TCS.
- GSTR-8 reporting data.
- Merchant tax reports.

Current notified Section 52 TCS rates should be configurable rather than hardcoded.

## 9.2 Income Tax Section 194-O

Support:

- Seller-wise gross transaction tracking.
- Applicable TDS calculations.
- PAN/Aadhaar eligibility information where legally required.
- Exemption handling.
- TDS reports.
- Reconciliation.

GST TCS and income-tax TDS are separate obligations.

Do not combine them into one deduction field.

## 9.3 Invoicing

Keep document ownership explicit.

The seller is generally responsible for their product tax invoice under the proposed marketplace structure.

The platform issues its own commission/service invoices as applicable.

Support:

- Seller-specific invoices.
- Invoice numbering.
- Tax breakdown.
- HSN.
- Seller details.
- Customer details.
- Credit notes.
- Refund references.
- PDF generation.

Final invoice responsibilities must be reviewed by a CA.

## 9.4 Consumer Protection

Support:

- Seller disclosures.
- Platform contact details.
- Grievance officer information.
- Customer support.
- Return policies.
- Refund policies.
- Delivery policies.
- Product information.
- Country-of-origin disclosures where applicable.
- Complaint tracking.

Consumer complaints must follow the applicable statutory acknowledgement and resolution timelines.

## 9.5 DPDP

Design for:

- Privacy notices.
- Consent management.
- Consent withdrawal.
- Data access and correction.
- Data retention.
- Data deletion.
- Breach response.
- Data processor agreements.
- Access logging.

Implement the applicable commencement schedule of the DPDP Act and Rules.

Do not store unnecessary personal data.

---

# 10. Shipping and Logistics

Initial logistics integration candidate:

**Shiprocket**

Documentation:

https://apidocs.shiprocket.in/

Use an adapter architecture.

```typescript
interface ShippingProvider {
  checkServiceability(input: ServiceabilityInput): Promise<ServiceabilityResult>;

  calculateRates(input: RateInput): Promise<RateResult>;

  createShipment(input: ShipmentInput): Promise<ShipmentResult>;

  generateLabel(input: LabelInput): Promise<LabelResult>;

  cancelShipment(input: CancelShipmentInput): Promise<void>;

  trackShipment(input: TrackingInput): Promise<TrackingResult>;
}
```

Implement according to the selected provider's actual capabilities.

Support:

- Pincode serviceability.
- Pickup locations.
- Package dimensions.
- Weight.
- Volumetric weight.
- Courier selection.
- Shipment creation.
- AWB generation.
- Labels.
- Tracking.
- COD.
- NDR.
- RTO.
- Returns.
- Reverse shipping.

Shipping must be calculated independently for each merchant suborder.

COD is a separate financial flow and must be reconciled against logistics remittance records.

---

# 11. Database and Data Management

Use PostgreSQL as the primary transactional source of truth.

## 11.1 Database Conventions

- Use UUID primary keys.
- Use explicit foreign keys.
- Use database constraints.
- Use UTC timestamps.
- Use `TIMESTAMPTZ`.
- Store monetary amounts as integer paise.
- Store currency explicitly.
- Use transactions for financial and inventory operations.
- Add indexes for frequently queried fields.
- Use unique constraints for merchant slugs and hostnames.
- Use soft deletion only where justified.
- Keep audit history for critical operations.

## 11.2 Migrations

Every schema change must have a migration.

Never make undocumented production schema changes manually.

Rules:

1. Create a migration.
2. Review generated SQL.
3. Test on a development database.
4. Test rollback or recovery strategy.
5. Update relevant schema documentation.
6. Apply migrations through controlled deployment.

Do not use automatic destructive schema synchronization in production.

## 11.3 Seed Data

Maintain separate seed scripts for:

- Development.
- Testing.
- Demonstration.

Never place production merchant information or real customer data in seed files.

---

# 12. Environment and Secret Management

## 12.1 Environment Files

Use:

```text
.env.example
.env.local
.env.development
.env.test
```

Only `.env.example` may be committed.

All actual secret-bearing environment files must be ignored by Git.

Never commit:

- API keys.
- Database credentials.
- Cloudflare tokens.
- Payment secrets.
- Webhook secrets.
- SMTP credentials.
- JWT secrets.
- Customer data.
- Production configuration dumps.

## 12.2 Environment Variable Naming

Use clear and consistent prefixes.

Example:

```dotenv
# Application
NODE_ENV=development
APP_NAME=CommercePlatform
APP_URL=http://localhost:3000

# Domain
ROOT_DOMAIN=mystore.in
DEFAULT_STORE_PROTOCOL=https

# Database
DATABASE_URL=
DIRECT_DATABASE_URL=

# Cache
REDIS_URL=

# Cloudflare
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_ZONE_ID=
CLOUDFLARE_API_TOKEN=

# Object Storage
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=

# Payment
PAYMENT_PROVIDER=cashfree
CASHFREE_APP_ID=
CASHFREE_SECRET_KEY=
CASHFREE_WEBHOOK_SECRET=

# Shipping
SHIPPING_PROVIDER=shiprocket
SHIPROCKET_EMAIL=
SHIPROCKET_PASSWORD=

# Authentication
AUTH_SECRET=
SESSION_SECRET=

# Monitoring
SENTRY_DSN=
```

These are example names, not a claim that every variable is needed.

Only implement the variables required by actual code.

## 12.3 Environment Validation

Use a central environment validation module.

Requirements:

- Validate required variables at startup.
- Fail fast on missing configuration.
- Validate URLs.
- Validate enum values.
- Never silently substitute production secrets.
- Never expose server secrets to browser code.

Use `NEXT_PUBLIC_` only for intentionally public browser configuration.

## 12.4 Cloudflare Secrets

Use Cloudflare Worker secrets for production credentials.

Example:

```bash
pnpm exec wrangler secret put CASHFREE_SECRET_KEY
```

Never use plaintext production secrets in `wrangler.jsonc`.

Use separate credentials for development, staging, and production.

---

# 13. File Management and Repository Hygiene

## 13.1 File Creation Rules

Before creating a file:

1. Inspect the existing project structure.
2. Check whether a similar module already exists.
3. Reuse existing abstractions.
4. Follow the current naming convention.
5. Place files in the correct module.
6. Avoid unnecessary duplicate files.

Do not create multiple competing implementations of the same feature.

## 13.2 Documentation Structure

Keep documentation in `docs/`.

Suggested documents:

```text
docs/
├── architecture/
│   ├── system-overview.md
│   ├── tenancy.md
│   ├── domain-routing.md
│   ├── checkout-flow.md
│   ├── payment-flow.md
│   └── inventory-flow.md
│
├── decisions/
│   ├── commerce-engine.md
│   ├── database.md
│   ├── payment-provider.md
│   └── hosting.md
│
├── integrations/
│   ├── cashfree.md
│   ├── shiprocket.md
│   └── cloudflare.md
│
├── compliance/
│   ├── gst.md
│   ├── marketplace.md
│   ├── privacy.md
│   └── invoicing.md
│
├── deployment/
│   ├── development.md
│   ├── staging.md
│   └── production.md
│
└── api/
    ├── conventions.md
    └── error-handling.md
```

Update documentation whenever architectural behaviour changes.

## 13.3 Generated and Temporary Files

Do not commit:

- `node_modules/`
- `.next/`
- `.wrangler/`
- `dist/`
- `build/`
- Coverage output.
- Local database dumps.
- Temporary exports.
- Debug logs.
- Secrets.
- Generated customer data.

Use `.gitignore` consistently.

---

# 14. Coding Standards

## 14.1 TypeScript

- Use strict TypeScript.
- Avoid `any`.
- Prefer explicit interfaces for module boundaries.
- Validate external input at runtime.
- Avoid unnecessary type assertions.
- Use discriminated unions for state machines.
- Keep business logic separate from UI logic.

## 14.2 Naming

Use:

- `camelCase` for variables and functions.
- `PascalCase` for components, classes, and types.
- `UPPER_SNAKE_CASE` for constants where appropriate.
- Clear, descriptive module and file names.

Avoid vague names such as:

```text
data.ts
helper.ts
common.ts
utils2.ts
```

Prefer:

```text
merchant-domain.service.ts
inventory-reservation.service.ts
payment-webhook.handler.ts
order-settlement.service.ts
```

## 14.3 Error Handling

Use consistent error categories:

```text
VALIDATION_ERROR
UNAUTHORIZED
FORBIDDEN
NOT_FOUND
TENANT_ACCESS_DENIED
CONFLICT
INSUFFICIENT_STOCK
PAYMENT_FAILED
PAYMENT_VERIFICATION_FAILED
SHIPPING_ERROR
RATE_LIMITED
INTERNAL_ERROR
```

Never expose:

- Database connection strings.
- Stack traces in production.
- Payment secrets.
- Internal infrastructure information.
- Sensitive merchant/customer information.

## 14.4 API Design

Use consistent REST or the commerce engine's established API conventions.

Every endpoint must define:

- Authentication requirements.
- Authorization requirements.
- Tenant scope.
- Input validation.
- Response schema.
- Error behaviour.
- Idempotency requirements where applicable.

Use pagination for collection endpoints.

Use consistent response formats.

Do not create unnecessary endpoints when the selected commerce engine already provides suitable functionality.

---

# 15. Authentication and Authorization

Use secure server-side authentication.

Requirements:

- Password hashing using a modern password hashing algorithm.
- Secure sessions.
- HttpOnly cookies.
- Secure cookies in production.
- Appropriate SameSite configuration.
- Session expiry.
- Session rotation.
- CSRF protection where applicable.
- MFA for platform administrators.
- Password reset.
- Login rate limiting.
- Audit logging.

Implement RBAC with tenant scoping.

Example:

```text
Platform
  ├── Super Admin
  ├── Support Agent
  └── Finance Operator

Merchant
  ├── Owner
  ├── Manager
  ├── Inventory Manager
  ├── Order Manager
  └── Marketing Manager
```

A user having the `Inventory Manager` role in one merchant must not grant access to another merchant's inventory.

---

# 16. Testing Strategy

Testing is mandatory for critical business functionality.

## 16.1 Unit Tests

Test:

- Commission calculation.
- Tax calculation.
- Coupon validation.
- Inventory reservation.
- Order total calculation.
- Payment state transitions.
- Refund allocation.
- Shipping calculations.
- Domain validation.

## 16.2 Integration Tests

Test:

- Database transactions.
- Merchant registration.
- Product ownership.
- Multi-merchant cart.
- Order splitting.
- Payment provider adapters.
- Webhook processing.
- Settlement reconciliation.
- Inventory rollback.
- Shipping integration.

Use mocked external providers for deterministic tests.

## 16.3 End-to-End Tests

Test complete user journeys:

1. Merchant registration.
2. Merchant approval.
3. Store creation.
4. Product creation.
5. Customer visits merchant storefront.
6. Customer adds product to cart.
7. Customer checks out.
8. Payment is verified.
9. Order is created.
10. Merchant fulfils order.
11. Shipment is delivered.
12. Settlement is reconciled.

Also test the central marketplace with products from multiple merchants.

## 16.4 Security Tests

Mandatory cases:

- Merchant A cannot access Merchant B products.
- Merchant A cannot access Merchant B orders.
- Merchant A cannot access Merchant B inventory.
- Customer cannot modify payment amounts.
- Forged payment webhooks are rejected.
- Duplicate payment webhooks are idempotent.
- Checkout cannot oversell stock.
- Reserved subdomains cannot be claimed.
- Custom domains cannot be hijacked.
- Client-supplied tenant headers cannot bypass authorization.

## 16.5 Quality Gates

Before considering a task complete:

- TypeScript checks pass.
- Lint checks pass.
- Relevant unit tests pass.
- Relevant integration tests pass.
- Build succeeds.
- No secrets are committed.
- Tenant isolation is preserved.
- Documentation is updated when required.

Do not claim tests passed if they were not executed.

---

# 17. Background Processing

Use durable background jobs for operations that should not block customer requests.

Examples:

- Payment webhooks.
- Email notifications.
- SMS notifications.
- Invoice generation.
- Product imports.
- Settlement reconciliation.
- Shipment tracking updates.
- Inventory reservation expiry.
- Abandoned cart notifications.
- Scheduled promotions.
- Subscription renewals.

Use Cloudflare Queues or another suitable durable job system.

Every job should support:

- Unique job identifiers.
- Idempotency.
- Retries.
- Exponential backoff.
- Failure logging.
- Dead-letter handling.
- Monitoring.

Never assume a background job executes exactly once.

---

# 18. Cloudflare-Specific Engineering Rules

## 18.1 Workers

Use Workers for the Next.js application where supported.

Verify runtime compatibility before introducing Node.js-dependent libraries.

Do not assume a conventional Node.js commerce backend can run unchanged inside Workers.

If the selected commerce engine requires a conventional Node.js runtime, deploy it separately and connect it through authenticated APIs.

## 18.2 R2

Use Cloudflare R2 for:

- Product images.
- Merchant logos.
- Store banners.
- Product videos where suitable.
- Invoice documents.
- Other uploaded assets.

Use controlled upload workflows.

Validate:

- MIME type.
- File size.
- File extension.
- Image dimensions where appropriate.
- Ownership.
- Access permissions.

Never allow a merchant to overwrite another merchant's assets.

## 18.3 Queues

Use Queues for asynchronous work.

Keep payment state changes transactional and use an outbox or equivalent reliable event-publishing pattern when database changes must trigger background operations.

## 18.4 Caching

Public storefront content may be cached.

Never use a cache key that ignores the merchant hostname or tenant identity.

Do not publicly cache:

- Customer accounts.
- Cart contents.
- Checkout.
- Payment information.
- Order details.
- Merchant dashboards.
- Sensitive APIs.

Invalidate product and inventory caches when their source records change.

## 18.5 Domain Routing

Use the actual request hostname and a verified domain mapping.

Never infer merchant identity from an arbitrary URL parameter.

Use the hostname as a routing identifier, not as an authentication mechanism.

---

# 19. AI Agent Development Workflow

This section defines how AI agents should work in this repository.

## 19.1 Before Starting a Task

Every agent must:

1. Read this `AGENTS.md`.
2. Read the root `README.md`.
3. Inspect the repository structure.
4. Inspect relevant existing modules.
5. Check the current Git branch and working tree.
6. Review relevant architecture documents.
7. Identify existing functionality.
8. Understand the requested task and its dependencies.

Do not assume the repository is empty.

Do not overwrite working implementations merely because a different implementation is preferred.

## 19.2 Task Planning

For medium and large tasks, first prepare an implementation plan.

The plan should include:

- Objective.
- Existing implementation.
- Required changes.
- Affected modules.
- Database changes.
- API changes.
- Security implications.
- Tests.
- Documentation updates.

For small, well-defined tasks, proceed directly.

Do not ask for confirmation for every routine coding decision.

Ask for clarification when a missing business decision materially affects correctness.

## 19.3 Implementation Process

Follow this sequence:

```text
Understand
    |
    v
Inspect existing code
    |
    v
Identify architecture boundaries
    |
    v
Plan implementation
    |
    v
Implement minimal coherent changes
    |
    v
Run smoke tests
    |
    v
Run relevant automated tests
    |
    v
Review security and tenancy
    |
    v
Update documentation
    |
    v
Summarise changes
```

Prefer small, reviewable changes.

Do not implement unrelated features in the same task.

## 19.4 Smoke Testing First

After implementing a feature, perform a focused smoke test before expanding test coverage.

Example for merchant registration:

- Register a merchant.
- Create a store.
- Generate the hostname.
- Resolve the hostname.
- Load the merchant storefront.
- Confirm merchant isolation.

Then add unit and integration tests.

## 19.5 Existing Code Preservation

Before editing:

- Inspect the existing implementation.
- Understand its dependencies.
- Identify backward compatibility requirements.
- Preserve working functionality.
- Avoid unnecessary refactoring.

Never delete files, migrations, configuration, or tests without understanding their purpose.

## 19.6 Completion Report

After completing a task, report:

1. What was implemented.
2. Files created or modified.
3. Database migrations.
4. API changes.
5. Commands executed.
6. Tests executed and their results.
7. Known limitations.
8. Remaining work.

Do not report unimplemented functionality as complete.

---

# 20. Skills and Tools Expected From Coding Agents

Agents working on this project should have or develop the following engineering capabilities.

## Required Engineering Skills

### Frontend Development

- Next.js App Router.
- React.
- TypeScript.
- Server Components.
- Client Components.
- Tailwind CSS.
- Accessible UI.
- Responsive design.
- Form validation.
- State management.
- SEO.

### Backend Development

- Node.js.
- TypeScript.
- REST APIs.
- Database transactions.
- Authentication.
- RBAC.
- Multi-tenancy.
- Webhooks.
- Background jobs.
- API validation.

### Database Engineering

- PostgreSQL.
- Relational modelling.
- Indexing.
- Transactions.
- Constraints.
- Migrations.
- Query optimisation.
- Row-Level Security.
- Double-entry accounting fundamentals.

### Cloud and Infrastructure

- Cloudflare Workers.
- Wrangler.
- Cloudflare DNS.
- Wildcard routing.
- Cloudflare R2.
- Cloudflare Queues.
- Environment and secret management.
- Docker where needed.
- CI/CD.

### E-Commerce Domain Knowledge

- Product catalogues.
- Variants and SKUs.
- Inventory reservations.
- Order splitting.
- Payment orchestration.
- Refunds.
- Shipping.
- COD.
- Marketplace commissions.
- Merchant settlements.
- Promotions.

### Indian Compliance Knowledge

- GST.
- Section 52 TCS.
- Section 194-O.
- Consumer Protection (E-Commerce) Rules.
- DPDP Act and Rules.
- Seller invoicing.
- Payment aggregation and settlement regulation.

Agents must not invent legal requirements or tax rates. Verify current official documentation and clearly distinguish technical implementation from legal interpretation.

## Useful Tooling

Prefer:

- Git for version control.
- pnpm for package management.
- TypeScript compiler for type checking.
- ESLint for linting.
- Prettier for formatting.
- Vitest or Jest for unit tests.
- Playwright for browser tests.
- Docker for local infrastructure.
- Wrangler for Cloudflare deployment.
- PostgreSQL CLI or database GUI for inspection.
- Sentry or equivalent for error monitoring.

Use the existing repository's tooling where possible. Do not introduce competing tools without a clear benefit.

---

# 21. Git and Branch Management

Use feature-oriented branches.

Suggested naming:

```text
main
develop

feature/merchant-onboarding
feature/domain-routing
feature/product-catalogue
feature/inventory-management
feature/checkout
feature/payment-integration
feature/shipping-integration

fix/tenant-isolation
fix/payment-webhook
fix/inventory-race-condition

docs/architecture
```

Rules:

- Never force-push shared branches without explicit approval.
- Do not commit secrets.
- Do not overwrite unrelated user changes.
- Keep commits focused.
- Write meaningful commit messages.
- Do not commit generated build output.
- Review the Git diff before committing.

Suggested commit convention:

```text
feat(merchant): implement merchant onboarding
feat(inventory): add stock reservation
fix(payment): prevent duplicate webhook processing
docs(architecture): document tenant resolution
test(order): add multi-merchant checkout tests
```

---

# 22. Development and Deployment Environments

Maintain three environments.

## Development

Purpose:

- Local feature development.
- Seed data.
- Mock payment provider.
- Mock shipping provider.
- Fast iteration.

## Staging

Purpose:

- Production-like testing.
- Payment sandbox.
- Shipping sandbox where available.
- Merchant onboarding tests.
- End-to-end testing.
- Database migration validation.

## Production

Purpose:

- Real customers.
- Real merchants.
- Live payments.
- Real settlements.
- Real shipments.

Production requirements:

- Separate database.
- Separate credentials.
- Verified webhook configuration.
- Backups.
- Monitoring.
- Error tracking.
- Audit logging.
- Controlled deployment.
- Tested recovery process.

Never reuse production credentials in development or staging.

---

# 23. Performance and Scalability

The application should be designed to grow from a small number of merchants to a much larger marketplace.

Important considerations:

- Paginate catalogue APIs.
- Index merchant IDs and frequently queried fields.
- Avoid N+1 database queries.
- Use background jobs for bulk imports.
- Cache public product data.
- Use CDN delivery for images.
- Use database connection pooling.
- Use transaction-safe inventory reservations.
- Avoid loading entire merchant catalogues into memory.
- Use cursor pagination for large datasets.
- Optimise product search.
- Keep webhook processing lightweight.

Do not prematurely introduce distributed microservices.

Scale individual modules only when actual traffic or operational requirements justify it.

---

# 24. Product Development Priorities

Build in this order.

## Phase 1 — Foundation

- Repository setup.
- Architecture selection.
- Commerce engine evaluation.
- Database.
- Authentication.
- Tenant isolation.
- Merchant registration.
- Cloudflare domain routing.

## Phase 2 — Merchant Management

- Merchant profiles.
- KYC workflow.
- Seller agreements.
- Store creation.
- Merchant dashboard.
- Store branding.
- Product catalogue.

## Phase 3 — Commerce

- Product variants.
- Inventory.
- Warehouses.
- Cart.
- Checkout.
- Parent orders.
- Merchant suborders.
- Customer accounts.

## Phase 4 — Payments

- Provider onboarding.
- Payment adapter.
- Checkout integration.
- Webhooks.
- Payment allocations.
- Ledger.
- Commissions.
- Refunds.
- Settlement reconciliation.

## Phase 5 — Logistics

- Shipping adapter.
- Serviceability.
- Shipping rates.
- Shipment creation.
- Tracking.
- COD.
- Returns.
- RTO.

## Phase 6 — Marketplace Operations

- Coupons.
- Promotions.
- Reviews.
- Notifications.
- Customer support.
- Grievances.
- Invoices.
- Tax reporting.

## Phase 7 — Production Readiness

- Security testing.
- Tenant isolation testing.
- Load testing.
- Payment failure testing.
- Backup and recovery.
- Monitoring.
- Production deployment.

## Phase 8 — Advanced SaaS

- Custom domains.
- Subscription billing.
- Premium themes.
- Advanced analytics.
- Referral system.
- Loyalty.
- Multiple payment providers.
- Advanced inventory.
- Merchant APIs.

Never skip foundational security and payment correctness to accelerate feature development.

---

# 25. Important Architectural Decisions

Agents must follow these decisions unless a documented architectural change is approved.

| Decision | Current direction |
|---|---|
| Business model | Multi-vendor e-commerce SaaS |
| Payment model | Platform-managed through approved provider arrangement |
| Storefront model | Marketplace + independent stores |
| Hosting | Cloudflare Workers |
| Frontend | Next.js |
| Backend architecture | Modular monolith |
| Database | PostgreSQL |
| Object storage | Cloudflare R2 |
| Domain strategy | Wildcard subdomains |
| Custom domains | Cloudflare for SaaS |
| Commerce engine | Medusa / Mercur evaluation |
| Payment provider | Cashfree Easy Split evaluation |
| Shipping provider | Shiprocket evaluation |
| Financial accounting | Custom double-entry ledger |
| Tenant strategy | Shared database with strict isolation |
| Monetary storage | Integer paise |
| Background processing | Durable queues |

## Decisions Not Yet Finalised

Do not silently make these decisions:

- Final commerce engine.
- Final payment provider contract and approval.
- Final merchant-of-record and invoicing structure.
- Final commission rates.
- Final subscription pricing.
- Final tax calculation rules.
- Final settlement schedule.
- Final custom-domain pricing.
- Final production database provider.
- Final search provider.

Record each decision in `docs/decisions/` with its rationale and alternatives.

---

# 26. Non-Negotiable Rules

Every AI agent must obey the following:

1. Never compromise tenant isolation.
2. Never trust client-provided merchant IDs.
3. Never trust browser payment redirects.
4. Never process payment webhooks without signature verification.
5. Never store money using floating-point numbers.
6. Never mutate historical financial ledger entries.
7. Never hardcode provider-specific payment logic into commerce services.
8. Never create one deployment per merchant.
9. Never expose secrets to frontend code.
10. Never allow merchants to access other merchants' orders or inventory.
11. Never publish unapproved merchant stores.
12. Never assume COD is equivalent to prepaid payment.
13. Never ignore partial refunds or split fulfilment.
14. Never modify production schema without migrations.
15. Never claim a feature is implemented without verifying it.
16. Never remove working functionality without a justified reason.
17. Never introduce unnecessary dependencies.
18. Never hardcode changing tax rates or compliance rules throughout the codebase.
19. Never perform destructive Git, database, or infrastructure operations without appropriate approval.
20. Always update relevant documentation when architecture or important business behaviour changes.

---

# 27. Definition of Done

A task is complete only when:

- The requested functionality is implemented.
- Existing functionality remains intact.
- Tenant isolation is maintained.
- Input validation exists.
- Authorization is enforced.
- Relevant database migrations exist.
- Relevant tests pass.
- Build and type checks pass.
- Error handling is implemented.
- Security implications are reviewed.
- Documentation is updated.
- Known limitations are reported.

For payment, inventory, checkout, and financial features, include failure-path tests, not only successful-path tests.

---

# 28. Instructions for the Next Coding Agent

When starting work on this repository:

1. Read this file completely.
2. Inspect the existing codebase.
3. Identify the current implementation stage.
4. Identify which architecture decisions are already implemented.
5. Identify missing infrastructure.
6. Do not assume all planned modules exist.
7. Do not generate the entire application in one step.
8. Build one coherent module at a time.
9. Validate every important integration with a small working implementation.
10. Preserve all existing user work.

**First recommended task:**

Evaluate Medusa v2 and Mercur against the project's requirements. Set up a working local development environment and demonstrate merchant isolation, merchant-specific storefront routing, inventory management, and multi-merchant order splitting before committing to the final commerce architecture.

The first milestone is not a visually complete e-commerce website.

It is a reliable multi-tenant commerce foundation on which the entire platform can be built.

---

**End of project instructions.**

All agents and developers must treat this document as the primary engineering reference. Where the actual implementation differs from the proposed architecture, inspect the code, document the discrepancy, and update the architecture deliberately rather than silently introducing conflicting implementations.