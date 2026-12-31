# Database

Supabase Postgres with SQL migrations in `supabase/migrations`. All money is integer paisa (`bigint`, 1 taka = 100). Every table in `public` has Row Level Security on.

## Migrations

| File                        | Contents                                                                                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `..0100_foundation`         | Extensions, profiles, roles, permissions, staff members, settings, audit log, permission helpers                                                           |
| `..0200_catalog_inventory`  | Categories (tree), brands, products, variants, images, videos, specs, relations, stock levels and movements, suppliers, purchase orders                    |
| `..0300_commerce`           | Customers, addresses, delivery zones and areas, carts, wishlists, flash sales, coupons, orders, items, status history, notes, payments, refunds, shipments |
| `..0400_content_marketing`  | Banners, pages, navigation, homepage sections, testimonials, reviews, campaigns, UTM sessions, tracking events, newsletter, consents, notifications, jobs  |
| `..0500_commerce_functions` | `compute_quote`, `place_order`, `set_order_status`, `track_order`, review verification and rating triggers                                                 |
| `..0600_rls`                | All RLS policies                                                                                                                                           |
| `..0700_storage`            | Storage buckets and upload policies                                                                                                                        |
| `..0800_staff_context`      | `my_staff_context()` for the admin app                                                                                                                     |
| `..0900_storefront_views`   | `product_cards` view, `trending_product_ids`, `bought_together_ids`, `search_suggest`                                                                      |
| `..1100_admin_dashboard`    | `admin_dashboard()`: sales, order queue, low stock, best sellers (money only with `reports.read`)                                                          |
| `..1200_admin_catalog`      | `admin_save_product()` saves a product, variants, opening stock, images and specs in one transaction; `admin_product_rows` view                            |
| `..1300_admin_staff`        | `admin_staff_list()` and `admin_find_user()` for staff managers                                                                                            |
| `..1400_courier_booking`    | One live courier booking per order (unique index), consignment lookup index                                                                                |
| `..1500` to `..1800`        | Checkout drafts, card fields, admin operations, outside-Dhaka fee                                                                                          |
| `..1000_protect_costs`      | Column grants that hide supplier costs from shoppers and staff; `variant_costs()` for catalog and report staff                                             |

Later updates (`202612` + day):

| File                                | Contents                                                                                                                   | On the live shop (22 Dec 2026) |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `10…0100_product_delivery_options`  | Delivery charges and free-delivery offers per product                                                                      | Yes                            |
| `11…0100`, `11…0200`                | Editable homepage; `rate_limits` and `hit_rate_limit()`                                                                    | Yes                            |
| `17…0100` to `17…0300`              | `analytics_events`; video studio; package choice                                                                           | Yes                            |
| `18…0100` to `18…0300`              | Webhook repeats, quicker rules, courier sync and error fields                                                              | Yes                            |
| `19…0100`, `19…0200`                | Text styles and `device_order_locks`; landing page builder                                                                 | Yes                            |
| `20…0100` to `20…0300`              | Order numbers from 10001, product numbers from 101; deleting drafts; dashboard totals                                      | Yes                            |
| `22…0100` to `22…0400`              | Status and delivery lines; checkout verification; tag settings; landing prices                                             | Yes                            |
| `23…0100_incomplete_order_comments` | Comments on unfinished orders; history answers readable only with `orders.write`                                           | **No** (PR 28)                 |
| `23…0200_store_status_guard`        | Only a Super Admin can pause ordering                                                                                      | **No** (PR 30)                 |
| `24…0100_landing_publishing`        | Landing drafts, versions, publish and roll back, campaign dates                                                            | **No** (PR 31), needed first   |
| `24…0200_close_unused_rights`       | Takes away database rights nothing uses                                                                                    | **No** (PR 32)                 |
| `24…0300_quicker_access_rules`      | Staff rights are worked out once per question instead of once per row                                                      | **No** (PR 33)                 |
| `24…0400_problem_log`               | `problem_log` and `note_problem()`                                                                                         | **No** (PR 33)                 |
| `25…0100_reports`                   | One way to count sales and revenue; `report_summary`, `report_products`, `report_couriers`; quicker dashboard              | **No** (PR 34)                 |
| `26…0100_product_pictures`          | Captions and descriptions of product pictures; picture rows that stay; used and unused files; storage rules                | **No** (PR 36)                 |
| `26…0200_home_page_drafts`          | Home page draft and earlier versions, `publish_homepage()`; banner alt text, text position and category; two section kinds | **No** (PR 37), needed first   |
| `29…0100_pack_free_delivery`        | Free delivery per landing page pack; order lines say when a package had it. Run before the deploy                          | Yes                            |
| `30…0100_schema_migrations`         | `schema_migrations`: name and fingerprint of every update a store has had; closed to the website                           | **No** (multi-store PR)        |
| `30…0200_last_super_admin_guard`    | The last active Super Admin cannot be switched off, demoted or deleted; the role and its rights are protected              | **No** (multi-store PR)        |

One-time data updates for a single store live in `supabase/data-updates` (not run by the release script). Sadid Mart's
`20261230000100_check_sadid_mart_brand.sql` (read only) and `20261230000200_sadid_mart_brand_values.sql` write the shop's own
name, contact details, search wording, logo picture and hidden categories into its `brand` setting, because the code no longer
fills them in. Run the check first, then the update, **before** the website with neutral defaults goes live.

Until a store has a `schema_migrations` table, the live database has no table that lists applied updates; they are run by hand in Supabase's SQL editor. This table is the
record for Sadid Mart until its baseline is recorded (see [DEPLOYMENT.md](DEPLOYMENT.md)): change "No" to "Yes" and the date when one has been run.

`supabase/seed.sql` holds required configuration (roles, permissions, delivery zones, settings, templates, homepage sections, policy page stubs). `supabase/seed-sample-orders.sql` (`WITH_ORDERS=1`) adds about 50 sample orders over two weeks for the admin. `supabase/seed-sample-catalog.sql` is development data only and every item is named "Sample".

## Key rules enforced in the database

- **Checkout totals** come only from `compute_quote`: database prices, active flash sales, coupon rules, delivery zone fee, free-shipping threshold, the largest product surcharge, and VAT from `settings.checkout.tax`. `place_order` re-prices inside the transaction and rejects a request whose `expected_total` differs from what would be charged.
- **No overselling:** `place_order` locks stock rows in a fixed order, then reserves stock. A check constraint keeps `reserved <= on_hand`. Tested with two concurrent checkouts for the last units.
- **Stock lifecycle:** reserve on order, deduct on `shipped`, release on `cancelled`, restock on `returned`. Each change writes a `stock_movements` row.
- **Order status** changes only along allowed transitions (`order_transition_allowed`), through `set_order_status`, which requires `orders.write` or the service role.
- **Order numbers** are plain numbers that count up from 10001 (`order_number_seq`). A refused order can leave a gap. Orders from before 20 December 2026 keep their old `PREFIX-YYMMDD-NNNNN` number.
- **Product numbers** (`products.public_id`, used for tracking) run from 101 to 999, so the shop can create 899 products in total before the rule has to be widened.
- **Coupons:** percent (with cap), fixed, free shipping; category scope including subcategories, minimum subtotal, start and end, total and per-customer limits, first-order only. Cancelling an order frees the coupon use.
- **Pictures:** `media_refs()` lists every place that can name a stored picture, past orders and old landing page versions included. A file is deleted only when `media_in_use()` says nothing names it. A new column that holds a picture goes into that list; a test fails until it does.
- **Reviews** are always saved as pending; `is_verified` is set only when the reviewer has a delivered order with that product. Product rating averages use approved reviews only.
- **Supplier costs** (`product_variants.cost_price`, `order_items.unit_cost`) can't be selected through the API. The public `compute_quote` strips unit costs; `place_order` uses the internal `quote_internal`. Staff with `products.write` or `reports.read` read costs with `variant_costs(ids)`. Admin updates to variants must not ask for `cost_price` back in `returning`.
- **Sales and revenue** are counted in one place (`admin_dashboard`, `admin_dashboard_totals`, `report_*`). Sales = orders not cancelled, returned or refunded, with their delivery charge. Revenue = delivered orders minus refunds already paid back. An order belongs to the Bangladesh day it was placed on. Only staff with `reports.read` get amounts.
- **Messages to customers** (`notifications`): the unique `dedupe_key` allows one message of a kind per order. Staff can read the table but not write to it; the server does that after checking `orders.write`.
- **Audit log** records the acting user for staff writes to products, variants, categories, orders, coupons, delivery zones, refunds, banners, pages, campaigns, staff and settings.

## Roles

| Role                   | Rank | Permissions                                                                     |
| ---------------------- | ---- | ------------------------------------------------------------------------------- |
| Super Admin            | 100  | All                                                                             |
| Administrator          | 90   | All; can manage only staff ranked below 90                                      |
| Order Manager          | 50   | Orders (read, write, refund), customers, products read, inventory read, reports |
| Product Manager        | 50   | Products, inventory, reviews, reports                                           |
| Marketing Manager      | 50   | Marketing, content, reviews, customers read, products read, reports             |
| Customer Support Agent | 30   | Orders read, customers read and notes, products read                            |

Rights are checked by `has_permission('…')`, `is_staff()` and `staff_role_rank()`. In a rule, write them as
`(select public.has_permission('…'))`: Postgres then asks once per question instead of once per row. On 50,000 orders that
took the order list from 3.6 s to 0.6 s. A test (`supabase/tests/security.test.ts`) fails when a rule forgets it.

## Local testing

The test suite runs on plain Postgres 16 with a small shim (`supabase/tests/supabase-shim.sql`) that mimics Supabase's `auth.uid()`, `auth.jwt()` and the `anon`, `authenticated`, `service_role` roles.

```bash
# start any Postgres 16 on port 54322, then:
pnpm db:local:reset   # rebuilds pasara_test: shim + migrations + seeds
pnpm test:db          # totals, coupons, stock, two shoppers at once, rules for every role, landing pages, backup
```

## Deploying to Supabase

A new, empty project: run every file in `supabase/migrations` in name order, then `supabase/seed.sql` once. Never run the shim or the sample files against Supabase. For the live shop, follow "Database updates" in [DEPLOYMENT.md](DEPLOYMENT.md).

To make the first Super Admin, after that person signs up:

```sql
insert into public.staff_members (user_id, role_id)
select id, (select id from public.roles where key = 'super_admin') from auth.users where email = 'owner@example.com';
```
