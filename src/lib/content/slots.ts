import { LANDING_TEXTS } from "@/lib/landing/texts";

/**
 * Editable website text "slots". Each slot is one visible piece of text with a built-in default.
 * The admin editor stores only what the owner changed (text, hide, and a few style choices). Emptying a text
 * in the editor hides it. Nothing here can reach prices, totals, delivery fees, stock or other business logic.
 */
export const CONTENT_KEY = "site.content";
export const CONTENT_DRAFT_KEY = "site.content.draft";
export const CONTENT_CACHE_TAG = "settings:content";

export type SlotDef = {
  key: string;
  page: string;
  label: string;
  /** Plain-language note on where the text appears. */
  where: string;
  default: string;
  multiline?: boolean;
  /** Text that is blank by default and only shows once the owner writes something. */
  optional?: boolean;
  maxLength: number;
};

export const SLOTS: SlotDef[] = [
  {
    key: "home.notice",
    page: "Homepage",
    label: "Notice under the hero",
    where: "A line of text below the homepage slider. Hidden while empty.",
    default: "",
    optional: true,
    maxLength: 300,
  },
  {
    key: "header.search_placeholder",
    page: "Header",
    label: "Search box hint",
    where: "Grey hint inside the search box at the top of every page.",
    default: "Search products, brands and categories",
    maxLength: 80,
  },
  {
    key: "listing.empty",
    page: "Category pages",
    label: "No products message",
    where: "Shown when a category or search has no products.",
    default: "No products match these filters.",
    maxLength: 160,
  },
  {
    key: "products.heading",
    page: "Category pages",
    label: "All products heading",
    where: "The title of the All products page.",
    default: "All products",
    maxLength: 80,
  },
  {
    key: "categories.heading",
    page: "Category pages",
    label: "All categories heading",
    where: "The title of the All categories page.",
    default: "All categories",
    maxLength: 80,
  },
  {
    key: "offers.heading",
    page: "Offers",
    label: "Offers page heading",
    where: "The title of the offers page.",
    default: "Today’s offers",
    maxLength: 80,
  },
  {
    key: "flash.heading",
    page: "Offers",
    label: "Flash sale heading",
    where: "The title of the Flash sale page.",
    default: "Flash sale",
    maxLength: 80,
  },
  {
    key: "product.together",
    page: "Product pages",
    label: "Bought together heading",
    where: "Above the products that are often bought together.",
    default: "Frequently bought together",
    maxLength: 80,
  },
  {
    key: "product.related",
    page: "Product pages",
    label: "Similar products heading",
    where: "Above the similar products under a product.",
    default: "You may also like",
    maxLength: 80,
  },
  {
    key: "product.notice",
    page: "Product pages",
    label: "Notice under the buy buttons",
    where: "Shown on every product page, below the price and buttons. Hidden while empty.",
    default: "",
    optional: true,
    maxLength: 300,
  },
  {
    key: "cart.heading",
    page: "Cart",
    label: "Cart heading",
    where: "The title of the cart page.",
    default: "আপনার কার্ট",
    maxLength: 80,
  },
  {
    key: "cart.empty",
    page: "Cart",
    label: "Empty cart message",
    where: "Shown on the cart page when nothing has been added.",
    default: "আপনার কার্ট খালি।",
    maxLength: 160,
  },
  {
    key: "checkout.heading",
    page: "Checkout",
    label: "Checkout heading",
    where: "The large title at the top of the checkout page.",
    default: "চেকআউট",
    maxLength: 80,
  },
  {
    key: "checkout.notice",
    page: "Checkout",
    label: "Notice above the checkout form",
    where: "For example a delivery or payment reminder. Hidden while empty.",
    default: "",
    optional: true,
    multiline: true,
    maxLength: 400,
  },
  {
    key: "checkout.terms",
    page: "Checkout",
    label: "Line under the order button",
    where:
      "Shown on the checkout and product order forms. {terms}, {returns} and {privacy} become links to your policies. Landing pages have their own.",
    default: LANDING_TEXTS.co_terms,
    optional: true,
    multiline: true,
    maxLength: 400,
  },
  {
    key: "track.heading",
    page: "Order tracking",
    label: "Tracking page heading",
    where: "The title of the Track your order page.",
    default: "Track your order",
    maxLength: 80,
  },
  {
    key: "footer.note",
    page: "Footer",
    label: "Extra footer note",
    where: "A short line at the bottom of every page. Hidden while empty.",
    default: "",
    optional: true,
    maxLength: 300,
  },
];

export const SLOT_KEYS = new Set(SLOTS.map((s) => s.key));

export type SlotValue = {
  text?: string;
  hidden?: boolean;
  /** Font size in px. */
  sizeDesktop?: number;
  sizeMobile?: number;
  weight?: 400 | 500 | 600 | 700;
  color?: string;
  align?: "left" | "center" | "right";
};
export type ContentDoc = Record<string, SlotValue>;

const slug = (k: string) => k.replace(/[^a-z0-9]/g, "-");

/** CSS for one slot's style choices. All values are validated numbers, enums or #rrggbb, never free text. */
export function slotCss(key: string, v: SlotValue | undefined): string {
  if (!v) return "";
  const cls = `.cs-${slug(key)}`;
  const base: string[] = [];
  if (v.sizeMobile) base.push(`font-size:${v.sizeMobile}px`);
  if (v.weight) base.push(`font-weight:${v.weight}`);
  if (v.color) base.push(`color:${v.color}`);
  if (v.align) base.push(`text-align:${v.align}`);
  const out = base.length ? `${cls}{${base.join(";")}}` : "";
  return v.sizeDesktop ? `${out}@media(min-width:1024px){${cls}{font-size:${v.sizeDesktop}px}}` : out;
}
export const slotClass = (key: string) => `cs-${slug(key)}`;
