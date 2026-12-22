# Google Tag Manager: what is verified and what still needs Google

Verified in tests or a local browser (no Google access needed):

- Events pushed to `dataLayer`: `view_item`, `add_to_cart`, `begin_checkout`-style item payloads in BDT, with item fields and no customer details.
- Each event key is pushed once per page; `purchase` is pushed once per order ever (it remembers the order number in the browser, so a reload does not repeat it).
- `purchase` is pushed only when `shouldTrackPurchase` allows it (`src/lib/tracking/purchase.ts`): not for cancelled, returned or refunded orders, failed or still-pending online payments. Held, rejected and incomplete checkouts never become orders, so the confirmation page cannot open for them.
- No tag loads before the visitor accepts consent; the GTM id comes from Settings, not from code.

Still needs external Google access (not verified):

- That `googletagmanager.com/gtm.js` actually loads for the real container id (blocked from the build sandbox).
- That the container's own tags and triggers (GA4, Meta Pixel) receive and use these events: use GTM Preview / Tag Assistant on the live site.
- That GA4 shows the purchase once per order and with the right value: check DebugView and the Monetization reports.
