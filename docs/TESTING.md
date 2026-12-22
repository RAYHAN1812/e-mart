# Testing

| Layer    | Tool                          | Command         | What it covers                                                                                                                                |
| -------- | ----------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit     | Vitest + Testing Library      | `pnpm test`     | Money and Bangla formatting, order status rules, brand settings, product card, courier payloads, status mapping, webhook auth                 |
| Database | Vitest against local Postgres | `pnpm test:db`  | Quotes, place_order (including two concurrent checkouts for the last unit), RLS, cost-price hiding, staff ranks                               |
| Browser  | Playwright, desktop + mobile  | `pnpm test:e2e` | Storefront browsing, search, product page, cart, wishlist and compare, tracking, admin sign-in, order handling, product creation, role limits |
| Static   | TypeScript, ESLint, Prettier  | `pnpm check`    | Types, lint rules, formatting                                                                                                                 |

## Running browser tests against the local stack

```bash
pnpm local            # starts Docker database, API gateway and the app
E2E_DATA=1 E2E_AUTH=1 E2E_DB_URL=postgresql://postgres@localhost:54322/pasara_dev pnpm test:e2e
```

`playwright.config.ts` also starts `scripts/mock-providers.mjs`, a stand-in for Steadfast, FraudChecker.link and Pathao, and points
the app at it. If you start the app yourself, set `STEADFAST_BASE_URL`, `FRAUDCHECKER_BASE_URL` and `PATHAO_BASE_URL` as shown at
the top of that file. `e2e/verification.spec.ts` uses special phone numbers (0199...) to get each kind of answer.

`E2E_DATA` enables tests that need sample products; `E2E_AUTH` enables sign-in tests; `E2E_DB_URL` lets tests
read order numbers directly.

## Before each deploy

1. `pnpm check` and `pnpm test:db` pass.
2. `pnpm test:e2e` passes against staging.
3. Lighthouse (mobile) on the homepage, a category and a product page: 90+ for performance, accessibility,
   best practices and SEO.
4. Manual: place a COD order, book it with a courier in the sandbox, check the webhook moves the order.
5. Payments: run each gateway's sandbox, including a failed and a cancelled payment and a replayed IPN.

## Rules

- Never skip or delete a failing test to get green; fix the cause.
- Tests never call real courier or payment APIs; they mock `fetch`.

## What still needs live provider credentials (checkout verification)

Unit and database tests use fixed sample answers and a local mock of Steadfast. They do not prove how the real services answer.
Still to be confirmed once, by the owner or with the owner's approval, using the real credentials in Vercel:

- **Steadfast** (`STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY`): that `/fraud_check/score/{phone}` returns `delivery_ratio` as a percent
  for a number with history, and what it returns for a number with none. The "no history" rule depends on this.
- **FraudChecker.link** (`FRAUDCHECKER_API_KEY`): a successful answer (the only real answers seen so far were HTTP 429 limit errors and
  an earlier shape without `delivery_rate` or `risk_status`). If it sends `delivery_rate`/`risk_status` they are shown as returned;
  if not, the order page shows a clearly labelled rate calculated from its own totals.
- **Pathao**: has no documented customer-history service, so it is never called.
- Real checkout end to end with verification switched on (Admin, Settings, Checkout verification), using a real phone number.

Fraud and risk details (order page, incomplete orders, stored verification) are visible only to staff with the existing `orders.write`
permission. Support Agent, Product Manager and Marketing Manager do not see them.

`e2e/settings.spec.ts` changes settings the whole shop uses, so it runs last and alone (Playwright project `settings`).
To run only that file: `pnpm test:e2e --project=settings --no-deps`.
