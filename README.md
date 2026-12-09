# Pasara

A multi-category e-commerce platform for Bangladesh: customer storefront, a separate staff admin at `/admin`, and server-side integrations for payments, couriers, marketing and notifications.

Stack: Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4, shadcn/ui-style components on Radix, Supabase (Postgres, Auth, Storage), Vercel.

## Getting started

To try the whole shop and admin with sample data on your own computer, follow
[docs/run-locally.md](docs/run-locally.md) (`pnpm install`, then `pnpm local`).

For a bare dev server without data:

```bash
pnpm install
cp .env.example .env.local   # fill in what you have; nothing is required for Phase 2
pnpm dev                     # http://localhost:3000
```

Preview pages: `/styleguide` (shop design system) and `/styleguide/admin` (admin design system).

## Scripts

| Command         | What it does                                                                |
| --------------- | --------------------------------------------------------------------------- |
| `pnpm check`    | Type check, lint, format check and unit tests                               |
| `pnpm test`     | Unit and component tests (Vitest)                                           |
| `pnpm test:e2e` | Browser tests on desktop and mobile (Playwright); builds and starts the app |
| `pnpm format`   | Format the codebase with Prettier                                           |

If Playwright's own browser download is blocked, point it at an installed Chromium: `PW_CHROMIUM_PATH=/path/to/chrome pnpm test:e2e`.

## Brand system

Branding is data, not code. `src/config/brand.ts` defines the schema and the first-run defaults; every page reads the brand through `getBrand()` (`src/lib/brand/get-brand.ts`), which will read the `settings` table from Phase 3 onward. Colours become CSS variables on `<html>`, so changing them in the admin restyles the shop, admin, emails and invoices without a deploy.

## Project docs

- `docs/progress.md`: phase checklist and status
- `docs/design-system.md`: tokens and component rules for both design systems
