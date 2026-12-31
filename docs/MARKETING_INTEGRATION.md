# Marketing integration

Nothing here is connected until the owner supplies the IDs and we verify events arrive in each tool's
test view. No ads are created, boosted or paid for without explicit approval from the owner, in the owner's
own ad account.

## Consent

A Bangla consent banner offers "সব গ্রহণ করুন" and "শুধু প্রয়োজনীয়". Until the shopper accepts, no marketing
tag loads and no server event is sent. The choice is stored in the `consents` table and a first-party cookie.
GTM Consent Mode v2 defaults are `denied`.

## Meta Pixel + Conversions API

| Event            | Browser (Pixel)  | Server (Conversions API)                              |
| ---------------- | ---------------- | ----------------------------------------------------- |
| PageView         | every page       | no                                                    |
| ViewContent      | product, landing | yes                                                   |
| AddToCart        | add to cart      | yes                                                   |
| InitiateCheckout | checkout started | yes                                                   |
| Purchase         | order saved      | yes, looked up in the database with the order's token |

- Both sides send the same event id (the order number for Purchase, a UUID otherwise), so Meta counts them once.
- The server half (`src/app/api/meta-event`) is off until `NEXT_PUBLIC_META_PIXEL_ID` and `META_CAPI_ACCESS_TOKEN` are both
  set. `META_TEST_EVENT_CODE` is optional, for Meta's Test events screen only.
- Server events hold products, the browser name and Meta's own `_fbp`/`_fbc` cookies: no name, phone, email, address or IP.
- Sale amounts come from the saved order. The other server events carry no amount.
- **With Google Tag Manager** the Pixel lives in GTM. Give its Meta tags the Event ID `event_id` from the dataLayer, and for
  Purchase `ecommerce.transaction_id`, before adding the access token. Without that Meta counts each event twice.

## Google

- **GTM** (`NEXT_PUBLIC_GTM_ID`) loads on the first visit (consent is granted by default). The data layer uses GA4 ecommerce events:
  `view_item`, `add_to_cart`, `begin_checkout`, `add_payment_info`, `purchase` (with `transaction_id` = order number).
- **GA4** (`NEXT_PUBLIC_GA4_ID`) is configured inside GTM; the direct tag is used only if GTM isn't set.
- **Search Console** and **Merchant Center**: see SEO_STRATEGY.md.

## UTM and campaigns

- The first visit's `utm_*`, `fbclid` and `gclid` are stored in `utm_sessions` and copied onto the order's
  `attribution`, so the admin shows which campaign brought each order.
- Admin campaigns (planned) record planned budget and links only; they do not talk to ad platforms.

## Verification checklist (per environment)

1. Meta Events Manager > Test events shows browser and server Purchase with one deduplicated event.
2. GA4 DebugView shows the purchase with the right value and currency `BDT`.
3. Declining consent: no requests to facebook.com or google-analytics.com in the network panel.
