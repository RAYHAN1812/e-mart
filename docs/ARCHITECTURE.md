# Architecture

```
Browser ──► Vercel (Next.js 16, App Router, cache components)
              ├─ Storefront (Server Components, Bangla)      src/app/(store)
              ├─ Admin console (permission-checked)          src/app/admin
              ├─ Route handlers: search, webhooks            src/app/api
              └─ Server actions: cart, checkout, admin ops
                    │  publishable key + user session (RLS applies)
                    │  service key only for webhooks and jobs (server only)
                    ▼
            Supabase: Postgres (RLS on every table), Auth, Storage (product images)
                    ▲
   Couriers (Steadfast, Pathao) and payment gateways call our webhooks; we verify every call.
```

## Layers

- **Database is the source of truth for money and stock.** `compute_quote` prices a cart (database prices,
  flash sales, coupons, delivery zone, VAT). `place_order` re-prices inside a transaction, locks stock rows,
  reserves stock and rejects a mismatched `expected_total`. `set_order_status` enforces allowed transitions
  and applies stock side effects.
- **Permissions are checked three times:** the admin sidebar hides what a role can't use, every server action
  calls `requirePermission`, and RLS policies call `has_permission()` in the database.
- **Caching:** catalogue reads use `"use cache"` with `cacheTag`; admin writes call `revalidateTag`. Per-user data
  (cart, account) is never cached.
- **Secrets:** server-only modules import `server-only`, so a client import fails the build.

## Integrations

| Area      | Module                                                     | How it is trusted                                                                                     |
| --------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Steadfast | `src/lib/couriers/steadfast.ts`, `/api/webhooks/steadfast` | Api-Key/Secret-Key headers; webhook Bearer token compared in constant time                            |
| Pathao    | `src/lib/couriers/pathao.ts`, `/api/webhooks/pathao`       | OAuth token issued server-side; webhook `X-PATHAO-Signature` compared in constant time                |
| Booking   | `src/lib/couriers/book.ts`                                 | Placeholder row + unique index stop double booking; order moves to shipped through `set_order_status` |
| Payments  | planned `src/lib/payments/*`                               | Order is marked paid only after the gateway's validation API confirms amount and transaction ID       |
| Marketing | planned `src/lib/analytics/*`                              | Browser Pixel and server Conversions API share an `event_id` for deduplication; consent gates both    |

## Directory map

- `src/components/store`, `src/components/admin`, `src/components/ui`: UI, split by surface.
- `src/lib/catalog`: listing filters, sort and search. `src/lib/content`: pages and policy templates.
- `src/lib/bn.ts`, `src/lib/money.ts`: Bangla numbers, dates and taka formatting.
- `supabase/migrations`: schema, functions and RLS; `supabase/seed*.sql`: configuration and sample data.
- `docker-compose.yml`, `scripts/local*.mjs`: one-command local stack (Postgres + PostgREST + dev auth).
