import type { Brand } from "@/config/brand";
import type { DeliveryZone } from "@/lib/catalog/queries";
import { formatBDT } from "@/lib/money";
import type { Block } from "./blocks";

/**
 * Starting templates shown until the owner writes the real page in the admin.
 * They describe how the store software works and use only configured settings. They are
 * not legal advice, and the store owner must review them before launch.
 */
export const pageTitles: Record<string, string> = {
  about: "About us",
  contact: "Contact us",
  faq: "Frequently asked questions",
  "shipping-policy": "Shipping policy",
  "return-refund-policy": "Return and refund policy",
  "privacy-policy": "Privacy policy",
  terms: "Terms and conditions",
};

export function defaultPage(slug: string, brand: Brand, zones: DeliveryZone[]): Block[] {
  // Every charge here comes from the same delivery zones the cart and checkout use.
  const zoneLines = zones.map(
    (z) =>
      `${z.name}: ${formatBDT(z.base_fee)}, usually ${z.min_days} to ${z.max_days} days${z.free_shipping_threshold ? `. Free delivery on orders over ${formatBDT(z.free_shipping_threshold)}` : ""}.`,
  );
  const contact = [
    brand.contact.phone && `Phone: ${brand.contact.phone}`,
    brand.contact.whatsapp && `WhatsApp: ${brand.contact.whatsapp}`,
    `Email: ${brand.contact.email}`,
    `Address: ${brand.contact.address}`,
    `Hours: ${brand.contact.hours}`,
  ].filter(Boolean) as string[];

  switch (slug) {
    case "about":
      return [
        { type: "paragraph", text: `${brand.name} is an online store for Bangladesh. ${brand.tagline}` },
        { type: "paragraph", text: "We deliver across all 64 districts, with cash on delivery available everywhere." },
      ];
    case "contact":
      return [
        {
          type: "paragraph",
          text: "Questions about an order or a product? Reach us any of these ways. Please keep your order number ready.",
        },
        { type: "list", items: contact },
      ];
    case "faq":
      return [
        {
          type: "faq",
          question: "How do I place an order?",
          answer:
            "Add items to your cart, go to checkout, enter your name, phone number and delivery address, and choose a payment method. You don't need an account.",
        },
        {
          type: "faq",
          question: "Can I pay cash on delivery?",
          answer:
            "Yes. Pay the delivery person when your parcel arrives. Some high-value orders may need an advance for the delivery charge; checkout will tell you if so.",
        },
        {
          type: "faq",
          question: "How much is delivery and how long does it take?",
          answer: zoneLines.join(" ") || "Delivery charges are shown at checkout.",
        },
        {
          type: "faq",
          question: "How can I track my order?",
          answer: 'On the "Track order" page, enter the order number and the mobile number used for the order.',
        },
        {
          type: "faq",
          question: "Can I return a product?",
          answer:
            "Yes, within the return window in our return and refund policy, if the item is unused and in its original packaging.",
        },
      ];
    case "shipping-policy":
      return [
        { type: "paragraph", text: "We deliver to every district in Bangladesh through our courier partners." },
        { type: "heading", text: "Delivery charges and times" },
        {
          type: "list",
          items: zoneLines.length ? zoneLines : ["Delivery charges are shown at checkout before you confirm."],
        },
        {
          type: "paragraph",
          text: "Times are counted in working days from when we confirm your order. Large items may carry an extra delivery charge, which is shown on the product page and at checkout.",
        },
        { type: "heading", text: "Order confirmation" },
        {
          type: "paragraph",
          text: "We may call to confirm cash on delivery orders before shipping. If we can't reach you, we may hold or cancel the order.",
        },
      ];
    case "return-refund-policy":
      return [
        {
          type: "paragraph",
          text: "If something is wrong with your order, contact us within 7 days of delivery with your order number and photos of the item.",
        },
        { type: "heading", text: "What can be returned" },
        {
          type: "list",
          items: [
            "Items that arrive damaged, defective or different from what you ordered.",
            "Unused items in their original packaging with all tags and accessories.",
            "Some items, such as innerwear and opened personal care products, can't be returned for hygiene reasons.",
          ],
        },
        { type: "heading", text: "Refund" },
        {
          type: "paragraph",
          text: "Once we receive and check the item, we refund to your original payment method or to your bKash or Nagad number for cash on delivery orders. We'll tell you the expected time when we approve the refund.",
        },
      ];
    case "privacy-policy":
      return [
        { type: "paragraph", text: `This policy explains what ${brand.legalName} collects and why.` },
        { type: "heading", text: "What we collect" },
        {
          type: "list",
          items: [
            "Your name, phone number, email and delivery address, to deliver orders and contact you about them.",
            "Order and payment status. We never see or store your card or mobile wallet PIN.",
            "With your consent, browsing and advertising data through cookies and pixels, to measure and improve our marketing.",
          ],
        },
        { type: "heading", text: "Your choices" },
        {
          type: "list",
          items: [
            "You can unsubscribe from marketing messages at any time.",
            "You can turn off non-essential cookies from the cookie banner.",
            `You can ask us to correct or delete your data by contacting ${brand.contact.email}.`,
          ],
        },
      ];
    case "terms":
      return [
        {
          type: "paragraph",
          text: `By using this website and placing an order, you agree to these terms with ${brand.legalName}.`,
        },
        {
          type: "list",
          items: [
            "Prices are in Bangladeshi Taka and include any applicable VAT unless stated otherwise.",
            "We may cancel an order if an item is out of stock, a price was shown in error, or we suspect fraud. If you paid, we refund in full.",
            "Product photos are for illustration. Colours may vary slightly by screen.",
            "Delivery, returns and refunds follow our shipping policy and return and refund policy.",
          ],
        },
      ];
    default:
      return [];
  }
}
