# Speed

Goals on a phone: largest picture or text (LCP) within 2.5 s, no visible jumping (CLS under 0.1), an answer to a tap within
200 ms (INP), first byte within 800 ms, Lighthouse 90 or more.

## Measured on 22 December 2026

Local production build with sample data, before and after the changes below. Lighthouse 13.9, phone preset, middle of three runs:

| Page     | Score   | LCP (s)     | CLS           | Download (KB) |
| -------- | ------- | ----------- | ------------- | ------------- |
| Home     | 97 → 95 | 1.37 → 1.22 | 0.035 → 0.011 | 786 → 606     |
| Products | 91 → 94 | 3.25 → 2.81 | 0.009 → 0.011 | 739 → 589     |
| Category | 93 → 95 | 3.25 → 2.72 | 0.013 → 0.012 | 720 → 567     |
| Product  | 93 → 95 | 3.13 → 2.66 | 0.012 → 0.013 | 700 → 551     |

The home page is the middle of seven runs; single runs gave 87 to 98. Desktop: 100 on all four; the product list was 77 because
the page jumped while loading (CLS 0.662 → 0.017). Accessibility and best practices: 100 on all four.

A landing page with pictures, questions and the order form (after the changes, middle of three runs): phone 98, LCP 1.22 s, CLS
0.040, 629 KB; desktop 100.

Lighthouse calculates LCP for a slow phone network. In a browser really slowed down to slow 4G, the product list showed its
first pictures after 0.7 s (2.3 s before). The calculated value is still above 2.5 s on lists and products.

The live shop before these changes: phone 93 (home) and 95 (products), LCP 1.6 and 2.5 s, desktop 100 and 79. First byte 0.2 to
0.4 s (middle of five requests from the USA; not measured from Bangladesh). The late part of the home page came 0.7 to 1.4 s
after the first bytes; these changes remove that wait. Measure again after they go live.

### Answer to a tap

Real taps in Chrome with the processor slowed down 6 times, like a cheap Android phone. Time until the screen shows the answer:

| Tap                           | Time (ms)   |
| ----------------------------- | ----------- |
| Open the menu                 | 464 → 192   |
| Close the menu                | 480 → 128   |
| Open the filters              | 328 → 128   |
| Choose a size, add to cart    | 112 and 168 |
| Checkout: typing, area, +/−   | 64 to 144   |
| Order button, address missing | 112         |

## What makes it quick, and what would undo it

- The home page and its later product pages are saved whole. Reading the address, cookies or the time there makes every visitor
  wait for the server again.
- Only the first four product pictures and the first banner load at once. More `priority` pictures slow the first one down.
- Only the shop's chosen Bangla font loads early. A second early font costs every visitor about 140 KB.
- A waiting box needs the height of what replaces it (`min-h-…`), and a banner needs its shape (`src/lib/content/banner-ratio.ts`).
- Menu, filters and enlarged photo open in `src/components/store/modal.tsx`. A native `<dialog>`, `inert`, `pointer-events` or a
  CSS variable on the body makes the browser restyle every element of the page: 130 to 320 ms more per tap.
- Checkout asks our own server only. Courier and history checks happen after the order button, never while the page loads.
- Big uploads are shrunk by `next/image`, but a small original is still quicker: aim for under 500 KB.

## Measure again

- Real visitors: Search Console > Core Web Vitals, after about four weeks of traffic.
- One page now: <https://pagespeed.web.dev> with the live address, phone tab.
- Before a release: Lighthouse on `/`, `/products`, a category and a product, against `pnpm build && pnpm start`. Never against
  `pnpm dev`, which is many times slower.
