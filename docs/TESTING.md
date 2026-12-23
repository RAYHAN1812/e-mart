# Testing

| Layer      | Tool                          | Command                       | What it covers                                                                                                                                                         |
| ---------- | ----------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit       | Vitest + Testing Library      | `pnpm test`                   | Money and Bangla formatting, order status rules, brand settings, product card, courier payloads, status mapping, webhook auth                                          |
| Database   | Vitest against local Postgres | `pnpm test:db`                | Quotes, place_order (two shoppers after the last piece), rules for every role, landing pages, problem list, backup and restore                                         |
| Browser    | Playwright, desktop + mobile  | `pnpm test:e2e`               | Browsing, search, product page, cart, checkout and the order it makes, delivery-history checks, landing pages, tag events, tracking, admin work, settings, role limits |
| Access     | Playwright + axe              | `pnpm test:e2e accessibility` | WCAG 2.2 AA findings on shop, checkout, information and admin pages; everything the Tab key reaches stays in sight                                                     |
| Static     | TypeScript, ESLint, Prettier  | `pnpm check`                  | Types, lint rules, formatting                                                                                                                                          |
| Repository | `scripts/check`               | `pnpm check:repo`             | No keys or customer files in Git, applied database updates unchanged, no statement that deletes data without the owner's date                                          |

GitHub runs all of them on every pull request, on a production build with sample data, plus `pnpm audit --prod`. A red check doesn't
stop a merge until the owner makes the checks required (GitHub > Settings > Branches).

## Running browser tests against the local stack

They need a **freshly filled database**: they place orders, so stock runs out after a few runs.

```bash
pnpm local:reset                # start from clean sample data
pnpm local                      # database, sign-in service and the app; leave it running
E2E_DATA=1 E2E_AUTH=1 E2E_DB_URL=postgresql://postgres@localhost:54322/pasara_dev pnpm test:e2e
pnpm test:e2e --project=mobile  # phone size only
```

To test what customers really get, build first (`pnpm build`, with the database running) and use `pnpm start` instead of the
development server. The build reads the shop's settings and products, so it stops when the database can't be reached.

Database tests need Postgres 16 with the `C.UTF-8` or another UTF-8 locale; Bangla text fails on a plain ASCII database.
`pnpm db:local:reset` rebuilds `pasara_test`, and `TEST_DB_NAME` picks another name to run two groups side by side.

`playwright.config.ts` also starts `scripts/mock-providers.mjs`, a stand-in for Steadfast, FraudChecker.link and Pathao, and points
the app at it. If you start the app yourself, set `STEADFAST_BASE_URL`, `FRAUDCHECKER_BASE_URL` and `PATHAO_BASE_URL` as shown at
the top of that file. `e2e/verification.spec.ts` uses special phone numbers (0199...) to get each kind of answer.

`E2E_DATA` enables tests that need sample products; `E2E_AUTH` enables sign-in tests; `E2E_DB_URL` lets tests
read order numbers directly.

## Before each deploy

1. The pull request is green, and `pnpm check` and `pnpm test:db` pass.
2. The browser tests pass on a fresh local copy, on phone and desktop size.
3. Lighthouse (mobile) on the homepage, a category and a product page. Goal: 90 or more in each group.
4. If the change touches couriers: check it with `scripts/mock-providers.mjs`. A real booking makes a real parcel, so only the
   owner does that.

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
