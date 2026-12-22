# Load test

`scripts/load/run.mjs` plays many shoppers at once against a practice shop on your own computer: home, lists, search,
product pages, landing page, checkout with made-up orders, and optionally staff pages. It refuses any other address and
any database whose name doesn't contain `load`, so it can't reach the live shop. Couriers and FraudChecker are answered
by `scripts/mock-providers.mjs`.

## Run it

```bash
createdb -h localhost -p 54322 -U postgres sadid_load      # then load the shim, migrations and seeds as in TESTING.md
psql … -d sadid_load -f scripts/load/large-shop.sql         # 800 products, 50,000 orders
# point the local stack at sadid_load, build and start the app on port 3100, then:
node scripts/load/run.mjs --stages 25x30,50x30,100x30 --think 0        # finds the limit
node scripts/load/run.mjs --stages 50x60,100x60,200x60 --think 8       # like people who read a page first
node scripts/load/run.mjs --stages 40x30 --mix checkout                # orders only, then compares every order
```

After a checkout run the tool counts the orders in the database, adds up the reserved pieces, and sends some orders twice
to prove they aren't doubled.

## Results, 22 December 2026

**These numbers are for one 4-core test computer that ran the shop, the database and the shoppers together, with one copy
of the app. They are not the capacity of the live shop.** Vercel starts more copies when it needs them and the live
database is a separate computer, so the live shop should do better, but that has not been measured.

| Shoppers at once               | Requests a second | Average   | 95 of 100 faster than | 99 of 100 | Failed |
| ------------------------------ | ----------------- | --------- | --------------------- | --------- | ------ |
| 6, no pauses                   | 20.8              | 0.29 s    | 0.60 s                | 0.71 s    | 0      |
| 25, no pauses                  | 25.3              | 0.99 s    | 2.00 s                | 2.35 s    | 0      |
| 50, no pauses                  | 25.3              | 1.92 s    | 3.54 s                | 4.35 s    | 0      |
| 100, no pauses                 | 23.4              | 4.03 s    | 10.3 s                | 13.0 s    | 0      |
| 50, about 8 s between pages    | 8.8               | 0.08 s    | 0.19 s                | 0.25 s    | 0      |
| 100, about 8 s between pages   | 16.9              | 0.14 s    | 0.49 s                | 0.75 s    | 0      |
| 200, about 8 s between pages   | 25.7              | 1.37 s    | 4.33 s                | 5.49 s    | 0      |
| 40, checkout only (173 orders) | 39 to 40          | about 1 s | 2.1 to 2.8 s          |           | 0      |
| 80, checkout only (216 orders) | 39.9              | 2.02 s    | 5.04 s                |           | 0      |

- **Comfortable on this computer:** about 100 people browsing at once (17 requests a second). Around 25 requests a
  second it is full and people start to wait. Nothing broke or got lost beyond that point; answers only got slower.
- **A real fault it found:** in an early run one product page out of 621 requests answered "not found" while the database
  was still starting. A failed read was being saved as "this product doesn't exist". That is fixed, and later runs had no
  failures.
- **Orders:** every order was in the database once, the reserved stock matched, and repeated orders were not doubled.
- **What fills up first:** building pages in the app (about 60 ms of processor time for a home page, 40 ms for a list,
  8 ms for a saved product page). The database stayed at 0.13 to 0.57 of one core.
- **Memory:** the app used up to about 1.7 GB. **Database connections:** 10 to 13 at the peak.

## What this means for the live shop

- The Supabase plan's connection limit is not the first problem: Micro allows 60 direct and 200 pooled connections
  ([compute sizes](https://supabase.com/docs/guides/platform/compute-and-disk), December 2026).
- No plan needs to change on this evidence. Before a big campaign, repeat the test on a staging copy (a second Vercel
  project and a second Supabase project). That costs money, so it needs the owner's approval.
- During a campaign, watch `/api/health`, Settings > Performance, and Vercel > Observability.
