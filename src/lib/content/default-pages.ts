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
  terms: "শর্তাবলী এবং নীতিমালা",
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
    brand.contact.email && `Email: ${brand.contact.email}`,
    brand.contact.address && `Address: ${brand.contact.address}`,
    brand.contact.hours && `Hours: ${brand.contact.hours}`,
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
            `You can ask us to correct or delete your data by contacting us${brand.contact.email ? ` at ${brand.contact.email}` : ""}.`,
          ],
        },
      ];
    case "terms":
      return [
        { type: "heading", text: `${brand.name}-এর সেবা ব্যবহারের শর্তাবলী` },
        { type: "heading", text: "১. সাধারণ শর্তাবলী" },
        {
          type: "paragraph",
          text: `${brand.name}-এর ওয়েবসাইট ব্যবহার করার মাধ্যমে আপনি এই শর্তাবলীতে সম্মত হচ্ছেন। আমাদের ওয়েবসাইটে পণ্য অর্ডার করা, ব্রাউজ করা বা যেকোনো সেবা গ্রহণ করার আগে অনুগ্রহ করে এই শর্তাবলী মনোযোগ সহকারে পড়ুন।`,
        },
        {
          type: "paragraph",
          text: "আমরা যেকোনো সময় এই শর্তাবলী পরিবর্তন বা আপডেট করার অধিকার সংরক্ষণ করি। পরিবর্তনগুলি এই পৃষ্ঠায় প্রকাশিত হওয়ার সাথে সাথে কার্যকর হবে।",
        },
        { type: "heading", text: "২. পণ্য অর্ডার এবং ডেলিভারি" },
        { type: "paragraph", text: "অর্ডার প্রক্রিয়া:" },
        {
          type: "list",
          items: [
            'পণ্য নির্বাচন করে "অর্ডার করুন" বাটনে ক্লিক করুন।',
            "সঠিক নাম, ঠিকানা এবং মোবাইল নম্বর প্রদান করুন।",
            "ডেলিভারি এরিয়া নির্বাচন করুন (ঢাকার ভিতরে/বাহিরে)।",
            "অর্ডার কনফার্ম করার পর আমরা আপনার সাথে যোগাযোগ করব।",
          ],
        },
        { type: "paragraph", text: "ডেলিভারি সময়:" },
        {
          type: "list",
          items: ["ঢাকার ভিতরে: ১-২ কর্মদিবস।", "ঢাকার বাহিরে: ২-৪ কর্মদিবস।", "বিশেষ ক্ষেত্রে ডেলিভারি সময় বাড়তে পারে।"],
        },
        { type: "paragraph", text: "ডেলিভারি চার্জ:" },
        {
          type: "paragraph",
          text: "ডেলিভারি চার্জ আপনার নির্বাচিত ডেলিভারি এলাকা (ঢাকার ভেতরে/বাইরে) অনুযায়ী চেকআউট পেজে অর্ডার করার আগেই দেখানো হয়।",
        },
        { type: "heading", text: "৩. পেমেন্ট পদ্ধতি" },
        { type: "paragraph", text: "আমরা নিম্নলিখিত পেমেন্ট পদ্ধতি গ্রহণ করি:" },
        {
          type: "list",
          items: [
            "ক্যাশ অন ডেলিভারি: পণ্য হাতে পাওয়ার পর নগদ টাকা প্রদান করুন।",
            "পণ্য প্রাপ্তির সময় সম্পূর্ণ টাকা প্রদান করতে হবে।",
            "ডেলিভারি চার্জসহ মোট টাকা প্রদান করতে হবে।",
          ],
        },
        { type: "heading", text: "৪. রিটার্ন এবং এক্সচেঞ্জ পলিসি" },
        {
          type: "paragraph",
          text: "আপনার যত প্রশ্ন আছে তা পণ্যের বর্ণনার সাথে মিলিয়ে অথবা আমাদের কাছ থেকে জেনে পণ্য অর্ডার করুন।",
        },
        { type: "paragraph", text: "গুরুত্বপূর্ণ: ছবি এবং বর্ণনার সাথে পণ্যের মিল থাকলে পণ্য ফেরত নেওয়া হবে না।" },
        { type: "paragraph", text: "এক্সচেঞ্জ শর্তাবলী:" },
        {
          type: "list",
          items: [
            "আপনি চাইলে আপনার গ্রহণ করা পণ্যের সমমূল্যের কিংবা বেশি মূল্যের পণ্য নিতে পারবেন।",
            "বেশি মূল্যের পণ্যের ক্ষেত্রে অতিরিক্ত টাকা প্রদান করতে হবে।",
            "কম মূল্যের পণ্য এক্সচেঞ্জ করা যাবে না।",
            "পণ্য আনা-নেওয়ার খরচ ক্রেতাকে বহন করতে হবে।",
          ],
        },
        { type: "paragraph", text: "পণ্য ফেরত/এক্সচেঞ্জের শর্ত:" },
        {
          type: "list",
          items: [
            "পণ্য অবশ্যই অব্যবহৃত অবস্থায় থাকতে হবে।",
            "পণ্যের মূল প্যাকেজিং এবং ট্যাগ অক্ষত থাকতে হবে।",
            "পণ্যের কোনো ক্ষতি বা দাগ থাকলে ফেরত নেওয়া হবে না।",
            "ক্রয়ের প্রমাণপত্র (রসিদ বা ইনভয়েস) থাকতে হবে।",
          ],
        },
        { type: "heading", text: "৫. ওয়ারেন্টি সার্ভিস" },
        {
          type: "paragraph",
          text: "যে সকল পণ্যে ওয়ারেন্টি আছে, সেগুলোর ওয়ারেন্টি সার্ভিস আমরা প্রদান করব। তবে কিছু ক্ষেত্রে পণ্যের ব্র্যান্ড সরাসরি সার্ভিস প্রদান করবে এবং সে ক্ষেত্রে আপনার নিকটস্থ সার্ভিস পয়েন্ট থেকে সার্ভিস নিতে পারবেন।",
        },
        { type: "paragraph", text: "ওয়ারেন্টি শর্তাবলী:" },
        {
          type: "list",
          items: [
            "ওয়ারেন্টি কার্ড এবং ক্রয়ের রসিদ সংরক্ষণ করুন।",
            "ওয়ারেন্টি শুধুমাত্র উৎপাদন ত্রুটির জন্য প্রযোজ্য।",
            "ভুল ব্যবহার বা দুর্ঘটনাজনিত ক্ষতি ওয়ারেন্টির আওতায় পড়ে না।",
            "পণ্য সার্ভিস করতে যাওয়া-আসা, পাঠানো এবং রিটার্ন করার খরচ ক্রেতাকে বহন করতে হবে।",
          ],
        },
        { type: "heading", text: "৬. পণ্যের মূল্য এবং স্টক" },
        {
          type: "list",
          items: [
            "ওয়েবসাইটে প্রদর্শিত সকল মূল্য বাংলাদেশী টাকায়।",
            "পূর্ব নোটিশ ছাড়াই মূল্য পরিবর্তন হতে পারে।",
            "ডিসকাউন্ট অফার নির্দিষ্ট সময়ের জন্য বৈধ।",
            "স্টক শেষ হলে পণ্য সরবরাহ করা সম্ভব নাও হতে পারে।",
            "স্টক না থাকলে আমরা আপনাকে অবহিত করব এবং বিকল্প সমাধান প্রদান করব।",
          ],
        },
        { type: "heading", text: "৭. গোপনীয়তা এবং তথ্য সুরক্ষা" },
        {
          type: "paragraph",
          text: "আমরা আপনার ব্যক্তিগত তথ্যের গোপনীয়তা রক্ষা করতে প্রতিশ্রুতিবদ্ধ। আপনার প্রদত্ত তথ্য শুধুমাত্র অর্ডার প্রসেসিং এবং ডেলিভারির জন্য ব্যবহার করা হবে।",
        },
        { type: "paragraph", text: "আমরা যে তথ্য সংগ্রহ করি:" },
        { type: "list", items: ["নাম এবং মোবাইল নম্বর।", "ডেলিভারি ঠিকানা।", "ইমেইল ঠিকানা (ঐচ্ছিক)।"] },
        {
          type: "paragraph",
          text: "আমরা আপনার তথ্য তৃতীয় পক্ষের সাথে শেয়ার করি না, শুধুমাত্র ডেলিভারি পার্টনারদের সাথে প্রয়োজনীয় তথ্য শেয়ার করা হয়।",
        },
        { type: "heading", text: "৮. দায়বদ্ধতার সীমাবদ্ধতা" },
        {
          type: "list",
          items: [
            "আমরা ওয়েবসাইটে প্রদর্শিত তথ্যের সঠিকতা নিশ্চিত করার চেষ্টা করি, তবে কিছু ত্রুটি থাকতে পারে।",
            "পণ্যের রঙ এবং চেহারা ডিভাইসের স্ক্রিনের উপর ভিত্তি করে ভিন্ন হতে পারে।",
            "প্রাকৃতিক দুর্যোগ, রাজনৈতিক অস্থিরতা ইত্যাদি অনিবার্য পরিস্থিতিতে ডেলিভারি বিলম্ব হতে পারে।",
            "পণ্য ব্যবহারে কোনো ক্ষতি বা আঘাতের জন্য আমরা দায়ী নই, প্রযোজ্য আইন সাপেক্ষে।",
          ],
        },
        { type: "heading", text: "৯. অর্ডার বাতিলকরণ" },
        { type: "paragraph", text: "ক্রেতার দ্বারা:" },
        {
          type: "list",
          items: [
            "অর্ডার কনফার্মেশনের ২৪ ঘণ্টার মধ্যে অর্ডার বাতিল করা যাবে, যদি পণ্য প্রেরণ না করা হয়ে থাকে।",
            "পণ্য প্রেরণের পর অর্ডার বাতিল করা যাবে না।",
          ],
        },
        { type: "paragraph", text: "আমাদের দ্বারা:" },
        {
          type: "list",
          items: [
            "পণ্য স্টকে না থাকলে।",
            "ঠিকানা যাচাই করতে না পারলে।",
            "মূল্য নির্ধারণে ত্রুটি থাকলে।",
            "প্রতারণামূলক অর্ডার সন্দেহ হলে।",
          ],
        },
        { type: "heading", text: "১০. যোগাযোগ" },
        {
          type: "paragraph",
          text: "এই শর্তাবলী সম্পর্কে কোনো প্রশ্ন বা সমস্যা থাকলে আমাদের সাথে যোগাযোগ করুন:",
        },
        {
          type: "list",
          items: [
            brand.name,
            ...(brand.contact.address ? [`ঠিকানা: ${brand.contact.address}`] : []),
            ...(brand.contact.email ? [`ইমেইল: ${brand.contact.email}`] : []),
            ...(brand.contact.phone ? [`ফোন: ${brand.contact.phone}`] : []),
          ],
        },
      ];
    default:
      return [];
  }
}
