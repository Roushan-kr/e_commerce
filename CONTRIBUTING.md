# Contributing to CommercePlatform

Thank you for your interest in contributing! This guide covers how to set up your local environment, follow our engineering standards, and submit pull requests.

## Prerequisites

- **Node.js** 20+
- **pnpm** 10+
- **Docker & Docker Compose** (for local PostgreSQL and Redis)

## Getting Started

1. **Fork and clone** the repository:
   ```bash
   git clone <your-fork-url>
   cd e_commerce
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
3. **Start local services** (PostgreSQL on port `55432`, Redis on port `6379`):
   ```bash
   docker compose up -d
   ```
4. **Install dependencies, run migrations, and seed data:**
   ```bash
   pnpm install
   pnpm db:migrate
   pnpm db:seed
   ```
5. **Start the development server:**
   ```bash
   pnpm --filter @ecommerce/web dev
   ```

## Running Checks & Tests

Before opening a pull request, ensure all typechecks and tests pass:

```bash
pnpm typecheck
pnpm test
```

If you modified Drizzle schemas in `packages/db/src/schema/`, generate and apply migrations:

```bash
pnpm db:generate
pnpm db:migrate
```

## Engineering & UI Standards

- **Money:** Store and calculate all monetary values in **integer paise** (never floating-point).
- **Tenant Isolation:** Derive `merchantId` and `customerId` strictly from authenticated server-side sessions—never trust client-supplied IDs.
- **Design System:** Follow [apps/web/DESIGN_SYSTEM.md](apps/web/DESIGN_SYSTEM.md) and use CSS variables from [apps/web/src/app/globals.css](apps/web/src/app/globals.css).
- **Documentation:** See [docs.md](docs.md) and [docs/limitations.md](docs/limitations.md) for architecture and known limitations.

## Pull Request Process

1. Create a feature or fix branch from `main` (`feat/<topic>` or `fix/<topic>`).
2. Keep commits focused and use [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat(tax): ...`, `fix(auth): ...`).
3. Ensure `pnpm typecheck` and `pnpm test` pass with zero failures.
4. Open a pull request describing what changed, why, and how it was tested.
