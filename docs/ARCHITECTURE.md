# Architecture

```
Browser ──► Vercel (Next.js 16, App Router, cache components)
              ├─ Storefront (English, checkout in Bangla)     src/app/(store)
              ├─ Landing pages for campaigns                 src/app/lp
              ├─ Admin console (permission-checked)          src/app/admin
              ├─ Route handlers: search, webhooks, health    src/app/api
              └─ Server actions: cart, checkout, admin ops
                    │  publishable key + user session (RLS applies)
                    │  service key only for webhooks and jobs (server only)
                    ▼
            Supabase: Postgres (RLS on every table), Auth, Storage (product images)
                    ▲
   Couriers (Steadfast, Pathao) call our webhooks; we verify every call. Online payment is not built yet.
```

## Many stores, one code base

One repository, one Vercel project and one Supabase project **per store**. A store's name, contact details, colours, hidden
categories, texts and every other setting are rows in its own database (`settings.brand` and the others); the code holds only
neutral starting values (`src/config/brand.ts`) and `src/lib/repo-rules.test.ts` fails if a store's name or contact detail appears
in `src`. Sessions are cookies named after each Supabase project, and every key is a per-project environment variable, so one
store cannot sign in to or read another. Which database updates a store has had is recorded in its `schema_migrations`
table. See [DEPLOYMENT.md](DEPLOYMENT.md) and [NEW_STORE.md](NEW_STORE.md).

## Layers

- **Database is the source of truth for money and stock.** `compute_quote` prices a cart (database prices,
  flash sales, coupons, delivery zone, VAT). `place_order` re-prices inside a transaction, locks stock rows,
  reserves stock and rejects a mismatched `expected_total`. `set_order_status` enforces allowed transitions
  and applies stock side effects.
- **Permissions are checked three times:** the admin sidebar hides what a role can't use, every server action
  calls `requirePermission`, and RLS policies call `has_permission()` in the database.
- **Caching:** catalogue reads use `"use cache"` with `cacheTag`; admin writes that the whole shop shows call `refreshShop` (src/lib/cache), which clears the tag and then opens the pages again; others call `updateTag`. Per-user data
  (cart, account) is never cached. A failed database read is never saved: every read inside a `"use cache"` function ends
  with `.throwOnError()`, so a short outage can't turn into "product not found" (`src/lib/catalog/saved-reads.test.ts`).
- **The home page is saved whole.** It never reads the address, so it needs no server. Page 2 of its product list is a page of
  its own (`src/app/(store)/home/[page]`), shown at `/?page=2` through a rewrite; link to it with `Pagination`, not `next/link`.
- **All products and the categories are saved whole too**, for an address without a filter, an order or a page number
  (`src/lib/catalog/listing-params.ts`): a rewrite sends those to `src/app/(store)/list`. With one, the page reads the address
  and is made on the server at each visit. Cart, checkout, account and search are not touched by this.
- **Pages stay still while they load.** The banner's shape is read from its file when the page is saved, waiting boxes have the
  height of what replaces them, and only the first pictures load at once.
- **Secrets:** server-only modules import `server-only`, so a client import fails the build.
- **Problems** are counted without personal details in `problem_log` (`src/lib/monitor.ts`): see [OPERATIONS.md](OPERATIONS.md).

## Integrations

| Area           | Module                                                     | How it is trusted                                                                                     |
| -------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Steadfast      | `src/lib/couriers/steadfast.ts`, `/api/webhooks/steadfast` | Api-Key/Secret-Key headers; webhook Bearer token compared in constant time                            |
| Pathao         | `src/lib/couriers/pathao.ts`, `/api/webhooks/pathao`       | OAuth token issued server-side; webhook `X-PATHAO-Signature` compared in constant time                |
| Booking        | `src/lib/couriers/book.ts`                                 | Placeholder row + unique index stop double booking; order moves to shipped through `set_order_status` |
| FraudChecker   | `src/lib/admin/fraudchecker.ts`                            | Asked from the server only, at most 30 times an hour; the answer is advice for staff                  |
| Checkout check | `src/lib/checkout/verify-server.ts`                        | Off by default. May hold an order for review, never refuses a customer for good                       |
| Order messages | `src/lib/messages`                                         | Opened by staff in WhatsApp or SMS on their own phone; no sending service, no key                     |
| Payments       | not built                                                  | Order is marked paid only after the gateway's validation API confirms amount and transaction ID       |
| Marketing      | `src/lib/tracking/*`, `src/components/tracking/*`          | Google Tag Manager or Meta Pixel, only after consent; no personal details in events                   |

## Directory map

- `src/components/store`, `src/components/admin`, `src/components/ui`: UI, split by surface.
- `src/lib/catalog`: listing filters, sort and search. `src/lib/content`: pages and policy templates.
- `src/lib/admin/reports.ts`: periods, labels and rounding for Admin > Reports; the figures come from the database.
- `src/lib/bn.ts`, `src/lib/money.ts`: Bangla numbers, dates and taka formatting.
- `supabase/migrations`: schema, functions and RLS; `supabase/seed*.sql`: configuration and sample data.
- `scripts/backup`: locked backup and checked restore. `scripts/load`: load test. `scripts/check`: checks for secrets and database updates.
- `docker-compose.yml`, `scripts/local*.mjs`: one-command local stack (Postgres + PostgREST + dev auth).

## Other guides

[Database](DATABASE_SCHEMA.md) · [Addresses](API.md) · [Couriers, history checks and tags](INTEGRATIONS.md) ·
[Deploying and going back](DEPLOYMENT.md) · [Another store](NEW_STORE.md) · [Backup and recovery](BACKUP_AND_RECOVERY.md) ·
[Watching the shop](OPERATIONS.md) · [Customer data](PRIVACY_AND_DATA.md) · [Testing](TESTING.md) · [Speed](SPEED.md) ·
[Load test](LOAD_TEST.md)
