# Addresses the server answers

There is no public API for other programs. These routes serve the shop's own pages, the couriers and an uptime checker.
Everything else is a server action (a form on a page).

## Routes

| Address                                                             | Who may call it                             | What it does                                                                                     |
| ------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /api/health`                                                   | Anyone                                      | 200 or 503, one database question per 5 seconds at most                                          |
| `GET /api/search/suggest?q=`                                        | Anyone                                      | Search suggestions, active products only                                                         |
| `GET /api/products/cards?ids=`                                      | Anyone                                      | Product cards for wishlist, compare and recently viewed                                          |
| `GET /api/products/compare?ids=`                                    | Anyone                                      | Specifications for the compare page                                                              |
| `GET /api/products/recommend?viewed=`                               | Anyone                                      | Products from the same categories                                                                |
| `GET /api/cleanup`                                                  | Vercel, once a day (anyone may call it)     | Deletes unfinished checkouts past their time. Takes no input, says nothing                       |
| `POST /api/checkout-draft`                                          | The shop's own order forms                  | Saves an unfinished checkout for Incomplete orders. Never returns details. Limited per network   |
| `POST /api/track`                                                   | The shop's own pages                        | Anonymous page view. Always answers 204. See [PRIVACY_AND_DATA.md](PRIVACY_AND_DATA.md)          |
| `POST /api/webhooks/steadfast`                                      | Steadfast (Bearer token and signature)      | Parcel status. 401 not genuine, 4xx unusable, 5xx not saved (Steadfast tries again)              |
| `POST /api/webhooks/pathao`                                         | Pathao (secret header)                      | Same for Pathao, plus its one-time address check (202)                                           |
| `GET /auth/callback`                                                | People who open an email link               | Finishes sign-in, then goes only to addresses inside the shop (`safeLocalPath`)                  |
| `POST /admin/risk`                                                  | Staff with `orders.write`                   | Delivery history for the order page. The phone number is in the body, so it never lands in a log |
| `GET /admin/export/orders`                                          | Staff with `orders.read` and `reports.read` | CSV with names, phones and addresses. Written in the audit log before the first line is sent     |
| `GET /admin/export/reports?what=days\|products\|couriers&from=&to=` | Staff with `reports.read`                   | CSV of the figures on the Reports page, nothing personal                                         |
| `GET /admin/export/products`                                        | Staff with the right for that list          | CSV file. In all of these, cells that start like a formula are made harmless                     |

The search and product routes share a limit of 200 requests in 10 seconds per network (429 when passed).

## Server actions

They live in `actions.ts` files next to the page that uses them. Each one that changes something:

1. checks the person again with `requirePermission("…")`, whatever the page showed,
2. checks the input with a zod schema,
3. writes with the person's own session, so the database rules apply as well,
4. clears the saved pages it affects.

Customer actions (`src/app/(store)/checkout/actions.ts`, `track-order/actions.ts`, `account/auth-actions.ts`,
`product/[slug]/review-actions.ts`, `newsletter-actions.ts`) use the limits in `src/lib/limits.ts`, which staff can read in
Settings > Security & access.

## Placing an order

1. The page asks `getQuote` for the total. The database works it out (`compute_quote`).
2. The page sends name, phone, address, products and the total it showed. **Prices from the browser are never used.**
3. `placeOrder` (`src/lib/checkout/server.ts`) checks the limits, a repeat of the same checkout and, if it is switched on, the
   delivery history. Then the database function `place_order` locks the stock, prices everything again and refuses if the
   total isn't the one the shopper saw.
4. The same checkout sent twice gives the same order back.
