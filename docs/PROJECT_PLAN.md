# Sadid Mart: project plan

**Goal:** a fast, trustworthy, Bangla-first online shop for Bangladesh at **sadidmartbd.com**, with an admin
console that runs day-to-day operations: orders, stock, couriers, payments, marketing.

**Brand:** Sadid Mart, "Shop Smart, Live Better." Deep Green `#006B43`, Orange `#FF7900`, White.
Bangla fonts: Anek Bangla (headings) and Hind Siliguri (body).

## Phases

| #   | Phase                                                                                                                                        | Status                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | Research, brand, architecture                                                                                                                | Done                                     |
| 2   | Project setup, design system, CI                                                                                                             | Done                                     |
| 3   | Database, auth, six staff roles, RLS                                                                                                         | Done (local); needs the Supabase project |
| 4   | Storefront (homepage, listing, product, account, tracking, policies)                                                                         | Done, Bangla only                        |
| 5   | Admin dashboard (orders, products, stock, customers, content, staff, settings)                                                               | Done                                     |
| 6   | Marketplace-style UI, search and listing upgrades, offers and collections                                                                    | In progress                              |
| 7   | Cart and checkout: division/district/area, one delivery calculator, incomplete orders                                                        | Next                                     |
| 8   | Payments: COD, bKash, Nagad, Rocket, SSLCommerz (server-verified)                                                                            | Waiting on merchant keys                 |
| 9   | Couriers: Steadfast and Pathao booking + webhooks (done), RedX                                                                               | Steadfast and Pathao built; keys needed  |
| 10  | Admin additions: brands, CSV import/export, invoices, suppliers and purchase orders, returns and refunds, campaigns and UTM, abandoned carts | Planned                                  |
| 11  | Marketing: Meta Pixel + Conversions API, GA4, GTM, Search Console, Merchant Center, consent                                                  | Planned; needs account IDs               |
| 12  | Notifications: email, SMS, WhatsApp                                                                                                          | Planned; needs provider keys             |
| 13  | SEO, security headers (CSP, HSTS), performance (Lighthouse 90+), accessibility, full tests                                                   | Planned                                  |
| 14  | Staging on a preview URL, then production on sadidmartbd.com                                                                                 | Needs owner approval                     |

## What the owner provides

- Supabase account (free to start) and a Vercel account, both signed in by the owner.
- Merchant keys: bKash, Nagad, SSLCommerz; Steadfast and Pathao (added to the server environment, never pasted in chat).
- Meta Pixel ID and Conversions API token, GA4 and GTM IDs, Search Console and Merchant Center access.
- Real policy text (returns, privacy, terms), contact details, and product photos.
- Approval before production deploy and before any DNS change on sadidmartbd.com.

## Non-negotiables

- No fake statistics, reviews or payment confirmations. Sample data is labelled "নমুনা" and is removed before launch.
- No ad spend or ad creation without explicit approval and the owner's own account authorisation.
- Every critical bug is fixed before deploy; staging comes before production.
