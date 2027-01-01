# Couriers, delivery history and tracking tags

Keys live only in Vercel > Settings > Environment Variables (type Sensitive, environment Production). A change needs a
redeploy. Settings > Courier integrations shows whether each key is set, never its value.

## Steadfast

- **Keys:** `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` (Steadfast panel > API). Leave `STEADFAST_BASE_URL` empty.
- **Booking:** `src/lib/couriers/book.ts` writes a placeholder first; a unique index allows one live parcel per order, so
  two clicks can't book twice. The amount to collect is the unpaid part of the order. If Steadfast doesn't answer, the
  parcel is marked failed with a warning to check Steadfast's panel before trying again.
- **Webhook:** `https://sadidmartbd.com/api/webhooks/steadfast`. Token = `STEADFAST_WEBHOOK_TOKEN` (any long random text, the
  same in both places). The server checks the Bearer token and `X-Signature` (HMAC-SHA256 of the body with the same
  token). 401 = wrong token or signature, 5xx = not saved, Steadfast tries again.
- **Delivery history:** `GET /fraud_check/score/{phone}` on the same official address and keys.

## Pathao

- **Keys:** `PATHAO_CLIENT_ID`, `PATHAO_CLIENT_SECRET`, `PATHAO_USERNAME`, `PATHAO_PASSWORD`, `PATHAO_STORE_ID`. Set
  `PATHAO_SANDBOX=true` only for tests.
- **Webhook:** `https://sadidmartbd.com/api/webhooks/pathao`. There are two different secrets:
  `PATHAO_WEBHOOK_INTEGRATION_SECRET` answers Pathao's one-time check, `PATHAO_WEBHOOK_SECRET` is expected in
  `X-PATHAO-Signature` on every event after that.
- **Delivery history:** Pathao has no official service for it, so none is called. Unofficial dashboard addresses are not
  used without Pathao's written permission. The order page shows the shop's own Pathao parcels instead.

Status updates from both couriers pass the same rules: retries of one event count once, an older event never replaces a
newer status, and a delivered or returned parcel doesn't go back to "on the way".

## FraudChecker.link

- **Key:** `FRAUDCHECKER_API_KEY`. The key is sent from the server only. It is part of the request address, as the
  provider requires, so provider errors are cleaned before they are logged.
- One lookup per phone is kept for 6 hours. A failure is forgotten after about a minute, a provider limit after 10 to 15
  minutes. The shop asks at most 30 times an hour. If that limit can't be checked, no lookup is made.
- Fields the provider doesn't send are shown as "Not provided". Nothing is invented. A rate the shop works out itself is
  labelled as calculated.

## Checkout verification

Settings > Fraud protection (stored under `checkout.verification`). **It is off by default and only an admin can turn
it on.** When it is on, the customer's delivery history is looked up after they press the order button, and an order below the
chosen rate is kept under Incomplete orders for staff to decide. If a provider is slow, limited or down, the order goes
through as normal unless the admin chose otherwise. The result is advice for staff; it never blocks a customer for good.
Only staff with `orders.write` see it.

## Google Tag Manager

- Settings > SEO & analytics: switch, container ID (`GTM-…`) and the shopping events switch. With nothing saved there,
  `NEXT_PUBLIC_GTM_ID` is used.
- Visitors are not asked about cookies: consent is granted by default, so the tag loads on the first visit. It never loads
  for Do Not Track, after an earlier Decline, or after pressing Cookie settings.
- Events: `view_item`, `view_item_list`, `add_to_cart`, `remove_from_cart`, `begin_checkout`, `add_shipping_info`, `purchase`,
  `checkout_incomplete`. `purchase` is sent once per order, and not for incomplete, cancelled, returned, refunded or
  unpaid online orders.
- `add_to_cart` is sent by the cart buttons and by every order button: product page, product cards, "Add all" and, once per
  visit, when a shopper turns to the form of a landing page.
- After an order the shopper is taken to `/order-success/<order number>`, the only page that sends `purchase`. The order's
  secret is in the cookie `sm_order`, not in the address. The browser remembers the order number, so a refresh or an order
  staff changed never sends it again.
- Every event has `event_id` (a random id; `order_<order number>` for a sale), `event_time` in seconds and `source` (`store`),
  and ready-made values inside `ecommerce`: `content_type`, `content_ids`, `contents`, `num_items`, `content_name`,
  `content_category`. Read them with plain Data Layer Variables, for example `ecommerce.content_ids`.
- Items carry `item_brand`, `item_category`, `item_variant` and `index` where known. Also in `ecommerce`: `coupon`,
  `shipping_tier` (`add_shipping_info`), `item_list_id` and `item_list_name` (`view_item_list`).
- Only `purchase` holds customer data (`user_data`: name, phone as +880…, country, address), on every purchase. In the container use it in ads tags only, never in a Google Analytics tag, and don't add
  tags that read form fields.
- Put the Meta Pixel inside GTM. `NEXT_PUBLIC_META_PIXEL_ID` works only when GTM is off, so nothing is counted twice.
- TrackBridge (`src/lib/tracking/trackbridge.ts`) loads next to GTM on sadidmartbd.com only and reports to its own Meta dataset.
  Never give it the Pixel that GTM uses. `NEXT_PUBLIC_TRACKBRIDGE_SITE_ID=off` turns it off. It obeys Cookie settings and Do Not Track.
- What still has to be checked with a real Google account: [GTM_VERIFICATION.md](GTM_VERIFICATION.md).

## Messages to customers

No sending service is connected, so the shop sends nothing by itself. The message box on the order page and its texts in
Settings were removed at the owner's request (Dec 2026). What was sent before stays in `notifications`, and the texts stay in
the `customer_messages` setting.

To send automatically later: choose an SMS or email service (it costs money and needs the owner's approval), keep its key in a
server variable, and give every row in `notifications` a `dedupe_key` so no customer gets a message twice.

## Testing without the real services

`node scripts/mock-providers.mjs` answers for all three (phone numbers starting 0199 choose the answer). Never point tests at
the real addresses: a booking there is a real parcel.
