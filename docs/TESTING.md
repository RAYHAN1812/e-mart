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
