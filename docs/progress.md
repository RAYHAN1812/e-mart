# Progress

| Phase                              | Status                                   |
| ---------------------------------- | ---------------------------------------- |
| 1. Research, brand, architecture   | Done. Brand chosen: Pasara               |
| 2. Project setup and design system | Done locally; waiting for GitHub to push |
| 3. Database, auth, permissions     | Done locally; needs a Supabase account   |
| 4. Customer storefront             | Done locally                             |
| 5. Admin dashboard                 | Next                                     |
| 6 to 11                            | Not started                              |

## Phase 2 checklist

- [x] Next.js 16 + TypeScript + Tailwind 4 scaffold (Cache Components on)
- [x] shadcn/ui-style primitives on Radix: button, badge, input, label, card, separator, skeleton, table
- [x] Brand settings schema, defaults, cached loader, CSS variable injection
- [x] Shop and admin themes, fonts with Bangla coverage
- [x] Store components: product card, price, rating; admin: stat card, order status badge
- [x] Money helpers (integer paisa, BDT formatting) and order status transition rules
- [x] Vitest unit tests, Playwright desktop + mobile tests, GitHub Actions CI
- [x] Prettier formatting hook for Claude Code (`.claude/settings.json`)
- [ ] Push to a private GitHub repo (waiting for GitHub link and approval)

## Phase 3 checklist

- [x] 8 migrations, about 50 tables, all with RLS
- [x] Checkout quote, order placement, status changes, guest tracking as database functions
- [x] Six staff roles, 18 permissions, rank-based staff management
- [x] Seeds: roles, delivery zones (starting values), settings, notification templates, homepage layout, policy pages
- [x] Supabase clients (server, browser, public, service role), session refresh proxy, staff sign-in, permission guard
- [x] 28 database tests passing on local Postgres
- [ ] Push migrations to Supabase staging and production (waiting for Supabase account)
- [ ] Generate typed database client from the live schema

## Phase 4 checklist

- [x] Homepage from `homepage_sections`: hero slider, categories, flash sale countdown, featured, best sellers, new arrivals, trending, recommended (from recently viewed), testimonials, trust strip, newsletter
- [x] Header with awning announcement strip, search autocomplete, cart and wishlist counts; footer; mobile menu and tab bar
- [x] All products, category (with subcategories), all categories and search pages with filters (price, brand, rating, stock, discount), sorting and pagination
- [x] Product page: gallery with hover zoom and full-screen view, videos, variant picker with per-option stock, quantity, add to cart, buy now, wishlist, compare, delivery charges by zone, warranty, specifications, reviews with a review form (moderated), frequently bought together, related products, Product and Breadcrumb structured data
- [x] Wishlist, recently viewed and compare (up to 4, with specifications) pages
- [x] Guest order tracking by order number and phone
- [x] About, contact, FAQ (with FAQ structured data), shipping, return and refund, privacy and terms pages. They show starting templates until real text is written in the admin
- [x] Customer sign in, create account, password reset, account orders, order details, saved addresses and profile
- [x] Security fix from review: supplier cost prices were readable through the public API; now hidden with column grants and tested
- [x] 32 database tests, 22 unit tests, 25 browser tests (desktop and mobile) passing
- [ ] Customer sign-in needs Supabase Auth (email templates and the site URL), so it is untested end to end until the project exists
- [ ] Policy templates must be reviewed and replaced by the store owner before launch

Notes:

- Browser tests with data run with `E2E_DATA=1` (and `E2E_DB_URL` for order tracking) against the local stack or a staging project.
- Missing products and categories stream a not-found page with `noindex` and HTTP 200, which is how Next.js streaming works; unknown static pages return 404.
