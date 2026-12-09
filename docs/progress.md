# Progress

| Phase                              | Status                                   |
| ---------------------------------- | ---------------------------------------- |
| 1. Research, brand, architecture   | Done. Brand chosen: Pasara               |
| 2. Project setup and design system | Done locally; waiting for GitHub to push |
| 3. Database, auth, permissions     | Next; needs a Supabase account           |
| 4 to 11                            | Not started                              |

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
