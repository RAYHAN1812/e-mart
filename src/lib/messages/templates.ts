import type { OrderStatus } from "@/lib/order-status";

/**
 * Messages to a customer about their order. A staff member opens one in WhatsApp or SMS on their own phone and presses
 * Send there, so the shop itself sends nothing and pays nothing.
 */
export const MESSAGES_KEY = "customer_messages";

export const messageKinds = [
  "received",
  "confirmed",
  "dispatched",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;
export type MessageKind = (typeof messageKinds)[number];

export const messageLabel: Record<MessageKind, string> = {
  received: "Order received",
  confirmed: "Order confirmed",
  dispatched: "Handed to the courier",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** The one message that fits each order status, so a customer can't be told something that isn't true yet. */
export const messageFor: Record<OrderStatus, MessageKind | null> = {
  pending: "received",
  confirmed: "confirmed",
  processing: "confirmed",
  packed: "confirmed",
  shipped: "dispatched",
  out_for_delivery: "out_for_delivery",
  delivered: "delivered",
  cancelled: "cancelled",
  returned: null,
  refunded: null,
};

/** Details a text may use, written as {{name}}. */
export const placeholders = {
  name: "customer's name",
  number: "order number",
  total: "order total",
  due: "what is still to be paid on delivery",
  courier: "courier's name",
  tracking_code: "courier's tracking code",
  tracking_url: "link to the tracking page",
  brand: "shop's name",
  phone: "shop's phone number",
};
export type Placeholder = keyof typeof placeholders;
export type MessageValues = Record<Placeholder, string>;

export const standardText: Record<MessageKind, string> = {
  received: `প্রিয় {{name}},
{{brand}}-এ আপনার অর্ডার {{number}} আমরা পেয়েছি। মোট {{total}}।
অর্ডার নিশ্চিত করতে আমরা শীঘ্রই আপনাকে ফোন করব।
অর্ডারের অবস্থা দেখুন: {{tracking_url}}`,
  confirmed: `প্রিয় {{name}},
আপনার অর্ডার {{number}} নিশ্চিত করা হয়েছে। মোট {{total}}।
আমরা এখন পণ্য পাঠানোর প্রস্তুতি নিচ্ছি।
অর্ডারের অবস্থা দেখুন: {{tracking_url}}`,
  dispatched: `প্রিয় {{name}},
আপনার অর্ডার {{number}} কুরিয়ারে পাঠানো হয়েছে।
কুরিয়ার: {{courier}}, ট্র্যাকিং কোড: {{tracking_code}}
ডেলিভারির সময় দিতে হবে: {{due}}
অর্ডারের অবস্থা দেখুন: {{tracking_url}}`,
  out_for_delivery: `প্রিয় {{name}},
আপনার অর্ডার {{number}} ডেলিভারির জন্য বের হয়েছে। অনুগ্রহ করে ফোনটি চালু রাখুন।
ডেলিভারির সময় দিতে হবে: {{due}}`,
  delivered: `প্রিয় {{name}},
আপনার অর্ডার {{number}} ডেলিভারি হয়েছে। {{brand}} থেকে কেনাকাটার জন্য ধন্যবাদ।
কোনো সমস্যা হলে ফোন করুন: {{phone}}`,
  cancelled: `প্রিয় {{name}},
আপনার অর্ডার {{number}} বাতিল করা হয়েছে।
কোনো প্রশ্ন থাকলে ফোন করুন: {{phone}}`,
};

export const MAX_TEXT = 600;
const TOKEN = /\{\{\s*([a-z_]+)\s*\}\}/g;

/** Why a text can't be used, or null when it is fine. */
export function textProblem(text: string): string | null {
  const t = text.trim();
  if (t.length < 10) return "write at least 10 characters, or turn the message off.";
  if (t.length > MAX_TEXT) return `keep it under ${MAX_TEXT} characters.`;
  const unknown = [...t.matchAll(/\{\{([^{}]*)\}\}/g)]
    .map((m) => m[1].trim())
    .find((k) => !Object.hasOwn(placeholders, k));
  if (unknown !== undefined) return `the shop has no detail called {{${unknown}}}.`;
  if (/[{}]/.test(t.replace(TOKEN, ""))) return "a { or } is left over. Details are written like {{name}}.";
  return null;
}

/** Puts an order's details in. A line that needs something the order doesn't have, such as a tracking code, is left out. */
export function fillMessage(text: string, values: MessageValues): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => [...line.matchAll(TOKEN)].every((m) => values[m[1] as Placeholder]))
    .map((line) => line.replace(TOKEN, (_, k: Placeholder) => values[k]))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** How many SMS a text takes. One SMS holds 160 plain English characters, but only 70 once a Bangla letter is in it. */
export function smsParts(text: string): number {
  const [one, each] = /^[\n\r\x20-\x7e]*$/.test(text) ? [160, 153] : [70, 67];
  return text.length <= one ? 1 : Math.ceil(text.length / each);
}

/** Opens the phone's SMS app with the text ready. iPhone and Android both read this form of the link. */
export const smsLink = (phone: string, text: string) => `sms:+88${phone}?&body=${encodeURIComponent(text)}`;

export type MessageSettings = Record<MessageKind, { on: boolean; text: string }>;

/** What is saved, with the standard text wherever the owner hasn't written their own. */
export function parseMessages(stored: unknown): MessageSettings {
  const all = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  return Object.fromEntries(
    messageKinds.map((k) => {
      const m = (all[k] && typeof all[k] === "object" ? all[k] : {}) as { on?: unknown; text?: unknown };
      const own = typeof m.text === "string" && !textProblem(m.text) ? m.text : null;
      return [k, { on: m.on !== false, text: own ?? standardText[k] }];
    }),
  ) as MessageSettings;
}
