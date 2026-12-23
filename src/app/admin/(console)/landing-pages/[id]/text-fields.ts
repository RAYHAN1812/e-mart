import type { LandingTextKey } from "@/lib/landing/texts";

type Field = {
  key: LandingTextKey;
  label: string;
  hint?: string;
  /** Not a text on the page (or one whose look belongs to the browser), so it has no style. */
  noStyle?: boolean;
  /** As wide as its own words, so alignment would change nothing. */
  noAlign?: boolean;
  long?: boolean;
};

/** What staff read next to each text of `LANDING_TEXTS`, grouped by where it stands on the page. */
export const TEXT_GROUPS: { title: string; fields: Field[] }[] = [
  {
    title: "Top, hero and reviews",
    fields: [
      { key: "call_button", label: "Phone button at the top", hint: "{phone} is the phone number.", noAlign: true },
      { key: "rating_label", label: "Text beside the stars", noAlign: true },
      { key: "review_verified", label: "Label after the name of a verified buyer", noAlign: true },
      { key: "cd_days", label: "Countdown: days", noAlign: true },
      { key: "cd_hours", label: "Countdown: hours", noAlign: true },
      { key: "cd_minutes", label: "Countdown: minutes", noAlign: true },
      { key: "cd_seconds", label: "Countdown: seconds", noAlign: true },
    ],
  },
  {
    title: "Packages, options and stock",
    fields: [
      { key: "option_title", label: "Heading over the options" },
      { key: "pack_saving", label: "Saving label", hint: "{amount} is the saving.", noAlign: true },
      { key: "pack_low_stock", label: "Label when there is not enough stock", noAlign: true },
      { key: "pack_sold_out", label: "Label when it is sold out", noAlign: true },
      {
        key: "free_badge",
        label: "Free delivery label",
        hint: "With the page’s own delivery charges on, the free delivery text of that card is used.",
        noAlign: true,
      },
      { key: "chosen_label", label: "Line over the chosen price" },
      { key: "chosen_pack", label: "Line over the price of a package", hint: "{pack} and {quantity} are filled in." },
      { key: "chosen_count", label: "Line for more than one piece", hint: "{quantity} and {price} are filled in." },
      { key: "out_of_stock", label: "Message when the product is out of stock", long: true },
    ],
  },
  {
    title: "Delivery areas and order summary",
    fields: [
      { key: "area_inside", label: "Name of the area inside Dhaka", hint: "{shop} is the shop’s name for it." },
      { key: "area_outside", label: "Name of the area outside Dhaka", hint: "{shop} is the shop’s name for it." },
      { key: "sum_quantity", label: "Quantity", hint: "{quantity} is the number of pieces." },
      { key: "sum_subtotal", label: "Product price", hint: "Empty hides this line.", noAlign: true },
      { key: "sum_discount", label: "Discount", noAlign: true },
      { key: "sum_delivery", label: "Delivery charge", hint: "{area} is the chosen area.", noAlign: true },
      { key: "sum_free", label: "Said when delivery is free", noAlign: true },
      { key: "sum_choose_area", label: "Said before an area is chosen", noAlign: true },
      { key: "sum_offer", label: "Free delivery offer line" },
      {
        key: "sum_time",
        label: "Delivery time",
        hint: "{shop} is the shop’s own line. {min} and {max} are the days.",
      },
      { key: "sum_total", label: "Total", noAlign: true },
    ],
  },
  {
    title: "Under the order button",
    fields: [
      {
        key: "co_terms",
        label: "Terms line",
        hint: "{terms}, {returns} and {privacy} become the three links below.",
        long: true,
      },
      { key: "co_terms_link", label: "Link to the terms", noAlign: true },
      { key: "co_returns_link", label: "Link to the return policy", noAlign: true },
      { key: "co_privacy_link", label: "Link to the privacy policy", noAlign: true },
    ],
  },
  {
    title: "After an order",
    fields: [
      { key: "thanks_heading", label: "Heading", hint: "{shop} is the shop’s own text from Settings." },
      {
        key: "thanks_message",
        label: "Message",
        hint: "{shop} is the shop’s own text. {number} is the order number.",
        long: true,
      },
      { key: "thanks_number", label: "Order number", hint: "{number} is the order number.", noAlign: true },
      { key: "thanks_status", label: "Status and delivery line", hint: "{shop} is the shop’s own text." },
      { key: "thanks_link", label: "Link to the order", noAlign: true },
      { key: "received_heading", label: "Heading when our team checks the order first" },
      {
        key: "received_message",
        label: "Message when our team checks the order first",
        hint: "{shop} is the shop’s own text.",
        long: true,
      },
    ],
  },
  {
    title: "Messages while ordering",
    fields: [
      { key: "msg_placing", label: "Button while the order is sent", noStyle: true },
      { key: "msg_calculating", label: "Total is being worked out", noStyle: true },
      { key: "msg_confirm", label: "Total is ready, press again", hint: "{total} is the amount.", noStyle: true },
      { key: "msg_loading_total", label: "Total could not be loaded yet", noStyle: true },
      { key: "err_name", label: "Name is missing", noStyle: true },
      { key: "err_phone", label: "Phone number is wrong", noStyle: true },
      { key: "err_email", label: "Email is wrong", noStyle: true },
      { key: "err_address", label: "Address is missing", noStyle: true },
      { key: "err_area", label: "Delivery area is missing", noStyle: true },
      { key: "err_offline", label: "No connection", noStyle: true, long: true },
      { key: "err_other", label: "Can’t be ordered now", noStyle: true, long: true },
      { key: "err_unavailable", label: "Product is no longer for sale", noStyle: true, long: true },
      { key: "err_stock", label: "Not enough stock", noStyle: true, long: true },
      { key: "err_area_closed", label: "No delivery to this area", noStyle: true, long: true },
      { key: "err_pack_changed", label: "Package has changed", noStyle: true, long: true },
      { key: "err_price_changed", label: "Price has changed", noStyle: true, long: true },
    ],
  },
  {
    title: "Order bar, WhatsApp and footer",
    fields: [
      {
        key: "bar_button",
        label: "Button in the order bar",
        hint: "{button} is the text of the hero button.",
        noAlign: true,
      },
      {
        key: "wa_message",
        label: "Message that opens in WhatsApp",
        hint: "{product} is the product name.",
        noStyle: true,
        long: true,
      },
      { key: "footer_copy", label: "Copyright", hint: "{brand} is the shop’s name.", noAlign: true },
      { key: "footer_returns", label: "Link to the return policy", noAlign: true },
      { key: "footer_privacy", label: "Link to the privacy policy", noAlign: true },
    ],
  },
];
