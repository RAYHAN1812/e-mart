export const SETTINGS_TABS = [
  { id: "general", label: "General", hint: "Store name, logo, contact details and social pages." },
  {
    id: "appearance",
    label: "Storefront & appearance",
    hint: "Colours, header, footer, announcement bar, product cards, fonts and website text.",
  },
  {
    id: "checkout",
    label: "Checkout & delivery",
    hint: "Delivery charges, payment methods, order messages and returning customers.",
  },
  { id: "fraud", label: "Fraud protection", hint: "The delivery-history check that runs when a customer orders." },
  { id: "couriers", label: "Courier integrations", hint: "Connection status for Steadfast and Pathao." },
  {
    id: "seo",
    label: "SEO & analytics",
    hint: "How the shop looks in search results and shared links, and Google Tag Manager.",
  },
  {
    id: "notifications",
    label: "Notifications",
    hint: "What customers can be told about their order, and which messages the shop sends.",
  },
  { id: "security", label: "Security & access", hint: "Staff access, sign-in protection and recent changes." },
  { id: "performance", label: "Performance", hint: "Saved page copies, image handling and system health." },
  { id: "backup", label: "Backup & maintenance", hint: "Pausing orders, backups and the running version." },
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];
export const tabOf = (v: unknown): SettingsTab => SETTINGS_TABS.find((t) => t.id === v)?.id ?? "general";
