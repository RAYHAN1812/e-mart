# Website text editor (Settings → Website text)

## What exists now: nine text slots

| Slot key                    | Page                                       | Hidden while empty |
| --------------------------- | ------------------------------------------ | ------------------ |
| `home.notice`               | Homepage, under the hero                   | yes                |
| `header.search_placeholder` | Search box hint, every page                | no                 |
| `listing.empty`             | Category and search pages with no products | no                 |
| `product.notice`            | Product pages, under the buy buttons       | yes                |
| `cart.empty`                | Cart page, empty cart                      | no                 |
| `checkout.heading`          | Checkout title                             | no                 |
| `checkout.notice`           | Notice above the checkout form             | yes                |
| `track.heading`             | Track your order title                     | no                 |
| `footer.note`               | Footer, extra line                         | yes                |

Each slot can change its text, be hidden, and set desktop size, mobile size, weight, colour and alignment.
Empty values keep the built-in look. Changes go through draft, then publish; "Discard changes" returns to the
published version; "Reset to default" clears one slot.

How it works: `src/lib/content/slots.ts` (registry and CSS builder), `schema.ts` (validation), `get.ts` (cached
reader, tag `settings:content`), `src/components/site-text.tsx` (renders a slot), and
`src/app/admin/(console)/settings/content-editor.tsx` (the admin screen). Published content is the `settings`
row `site.content` (public); the draft is `site.content.draft` (staff only). Text is always rendered as plain
text; styles are built only from validated numbers, enums and `#rrggbb` colours. Only `settings.write` can save.

## Limits

- Only these nine texts are editable. Most other text is still in the source: header menu labels, product tabs,
  most checkout field labels and errors, success messages, the account pages, and policy pages (policy pages
  are editable under admin Content, not here).
- Per-slot style only: no buttons, section backgrounds, spacing, borders, images, banners or visibility rules
  per device. Buttons and the announcement bar have their own settings in "Storefront appearance".
- The preview shows the text in a frame, not the whole page. There is no full-page draft preview URL yet.
- One language: each slot has one text.

## Expansion plan

1. **More text slots (low risk, repeatable).** Add an entry to `SLOTS` and render it with `<SiteText slot="…">`
   (server component) or pass `await siteTextValue("…")` into a client component as a prop. Suggested next
   batch: header menu labels, product page tab names, checkout field labels and helper text, order-confirmation
   wording, tracking page labels, account page headings, newsletter and testimonial headings, error messages.
   Each batch needs a unit test for defaults and a look at both widths.
2. **Message templates with placeholders.** Reuse `fillTemplate` (`{number}`, `{phone}`) for confirmation and
   status messages that need values; validate that only known placeholders are used.
3. **Full-page draft preview.** A staff-only `?preview=draft` that makes `getSiteContent()` read the draft row
   (uncached, staff session required), with a banner. Needed before large visual changes.
4. **Section and button styling.** A second registry of "blocks" (hero, product card grid, buttons) with
   validated style fields (background, padding, radius, border, width) and separate desktop/mobile values,
   generated into scoped CSS exactly like `slotCss`. Reuse the landing-page builder's field components.
5. **Banners, header and footer content.** Logo, menu items, links and contact blocks as structured (not HTML)
   settings, with visibility per device.
6. **Safety checks to keep.** Plain text only; colours as hex; sizes as bounded integers; no HTML, no CSS
   strings from the admin; permission `settings.write`; cache tag refreshed on publish; defaults always present.
