# Sadid Mart: working rules

Sadid Mart (sadidmartbd.com) is an online shop for Bangladesh. Tagline "Shop Smart, Live Better."
Next.js 16 (App Router, cache components) on Vercel, Supabase Postgres with RLS, Tailwind 4.

@AGENTS.md

## Ground rules

- The storefront and admin are in **English** (owner's request, Dec 2026), with Latin digits (`formatBDT`, `bnNum`,
  `bnDate` in `src/lib` keep their names). Exceptions that stay Bangla: the অর্ডার করুন and কার্টে যোগ করুন buttons,
  the product details tabs (পণ্যের বিস্তারিত, ডেলিভারি এবং রিটার্ন পলিসি, রিভিউ), and product descriptions the owner writes.
- Brand: Deep Green `#006B43`, Orange `#FF7900`, White. Orange buttons use dark text (`#1A1A1A`) for contrast.
  Colours come from `src/config/brand.ts` and the `settings.brand` row, never hard-coded in components.
- Money is integer paisa everywhere (1 taka = 100). Never use floats for money.
- Totals, delivery fees, coupons and stock are decided in the database (`compute_quote`, `place_order`).
  The browser only displays them. Never trust a price, total or payment result sent by the browser.
- Payments are confirmed only by server-side verification with the gateway (IPN/validation API).
- Secrets live only in server environment variables. Never import `src/lib/supabase/admin.ts`,
  `env.server.ts` or `src/lib/couriers/*` from client components. Nothing secret gets a `NEXT_PUBLIC_` prefix.
- Delivery fees come from one place, `compute_quote`: the `delivery_zones` / `delivery_areas` tables plus per-product
  charges and the "free delivery for N or more" offer on `products`.
  Never auto-select the most expensive zone; the shopper picks their district and area.
- Deleted, draft or unknown products must return 404. Product text is rendered as plain text, never raw Markdown.

## Approval required (ask the owner first)

Production deploys, DNS changes for sadidmartbd.com, destructive migrations or data deletes, buying any
plan/domain/add-on, creating or spending on ads, and connecting ad or Google accounts. Never claim an
integration is connected without checking it live.

## Commands

| Task                            | Command                                            |
| ------------------------------- | -------------------------------------------------- |
| Run everything locally (Docker) | `pnpm local` (reset data: `pnpm local:reset`)      |
| Unit tests                      | `pnpm test`                                        |
| Type check, lint, format        | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` |
| Browser tests                   | `pnpm test:e2e` (see docs/TESTING.md for env vars) |
| All checks                      | `pnpm check`                                       |
| Secrets and database updates    | `pnpm check:repo`                                  |
| Backup, check a backup          | `pnpm backup`, `pnpm backup:restore <dir> --check` |

## Where things are

- `src/app/(store)`: storefront pages. `src/app/admin`: staff console. `src/app/api`: route handlers and webhooks.
- `src/app/admin/(console)/settings`: one section per `?tab=`. Forms use `SettingsForm`; every save goes through
  `saveSettings` (src/lib/settings/write.ts), which refuses to overwrite a newer change.
- Sales and revenue are defined once, in the database (`admin_dashboard*`, `report_*`); pages only display them.
- `src/lib/messages`: texts customers get about an order. Staff send them by hand; nothing is sent automatically.
- `src/lib/couriers`: Steadfast and Pathao clients and booking. `src/lib/catalog`: listing filters and queries.
- `supabase/migrations`: additive SQL migrations, applied in filename order. Never edit an applied migration;
  add a new one.
- Docs in `docs/`: `ARCHITECTURE.md` (links to all guides), `DATABASE_SCHEMA.md` (which updates are live), `API.md`,
  `INTEGRATIONS.md`, `DEPLOYMENT.md`, `BACKUP_AND_RECOVERY.md`, `OPERATIONS.md`, `PRIVACY_AND_DATA.md`, `TESTING.md`,
  `SPEED.md`, `LOAD_TEST.md`.

## Before you commit

Run `pnpm check`. For UI changes, also run the affected browser tests and look at a screenshot on a 390px
and a 1366px viewport.

## Security notes (2026-12-11)

- Rate limits: numbers in src/lib/limits.ts (shown in Settings), applied by `within()`/`allow()` in src/lib/rate-limit.ts, backed by `public.hit_rate_limit` (service role only). Used for sign-in, sign-up, password reset, orders, tracking, quotes, drafts, reviews, newsletter. Per-IP limits skip loopback/unknown IPs.
- `track_order`, `compute_quote` and `setting` can't be called by anon/authenticated; the server calls them with the service key.
- Uploads are checked by their bytes (src/lib/uploads.ts). Redirect targets go through `safeLocalPath`.
- Staff pictures go through `uploadPicture()` in the browser and `storePicture()` on the server, which names the file after its
  content. Delete files only with `removeUnusedPictures()`, after the change was saved.
- The local gateway (scripts/local-stack.mjs) also serves /storage/v1 from .local-storage/ so uploads work on a PC.

## Failed reads and access rules (2026-12-23)

- Inside a `"use cache"` function every database read ends with `.throwOnError()`. Otherwise a short outage is saved as "not found".
- In an access rule write `(select public.has_permission('…'))`, never the bare call: it runs once per query instead of per row.
- Report server problems with `noteProblem()` (src/lib/monitor.ts). Never pass it a phone, name, address or key.
- The home page is saved whole; keep it free of `searchParams`, cookies and the time. Link to its later product pages with `Pagination anchor`.
- A text field staff left empty shows nothing: never fall back to standard wording. Old records get it written out once
  (`fillStandardTexts` for landing pages, `blank_hides` for home page sections).
- The information pages must agree with each other and with docs/PRIVACY_AND_DATA.md (src/lib/content/default-pages.test.ts).
- `next build` needs a reachable database.
