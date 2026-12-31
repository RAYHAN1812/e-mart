# Google Tag Manager: what is verified and what still needs Google

Verified in tests or a local browser (no Google access needed):

- Events pushed to `dataLayer`: `view_item`, `add_to_cart`, `begin_checkout` and `purchase` in BDT, with the real product and
  order amounts and no customer details (`e2e/tracking.spec.ts` buys something and compares the event with the order).
- Each event key is pushed once per page; `purchase` is pushed once per order ever (it remembers the order number in the
  browser, so a reload does not repeat it).
- `purchase` is pushed only when `shouldTrackPurchase` allows it (`src/lib/tracking/purchase.ts`): not for cancelled, returned
  or refunded orders, failed or still-pending online payments. Held, rejected and incomplete checkouts never become orders,
  so the confirmation page cannot open for them.
- No tag loads before the visitor accepts consent; the GTM id comes from Settings, not from code.
- Google Tag Assistant can connect to the shop's window. The website's window and script rules (`next.config.ts`) used to stop
  it. The window rule is lifted only for addresses with Tag Assistant's own `gtm_debug`, never for the admin or accounts.

Still needs external Google access (not verified, `googletagmanager.com` is blocked where the tests run):

1. Admin > Settings > SEO & analytics > **Ask Google about the container**: says whether Google has the id published.
2. [Tag Assistant](https://tagassistant.google.com/) with the shop's address: open a product, add it to the cart
   and start a checkout. `view_item`, `add_to_cart` and `begin_checkout` must show up. A finished order there is a real order.
3. That the container's own tags (GA4, Meta Pixel) use these events, and that GA4 shows a purchase once with the right value:
   DebugView and the Monetization reports.

Limits of the website's script rules: Analytics 4 and the Meta Pixel work. Google Ads conversion tags and "Custom JavaScript"
variables in the container are blocked: such a variable gives `undefined`. Use the ready-made values in `ecommerce` instead
([INTEGRATIONS.md](INTEGRATIONS.md)). The hosts Google Ads needs would have to be added in `next.config.ts` first.
