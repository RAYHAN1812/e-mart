import type { Brand } from "@/config/brand";
import type { DeliveryZone } from "@/lib/catalog/queries";
import { formatBDT } from "@/lib/money";
import { bnNum } from "@/lib/bn";
import type { Block } from "./blocks";

/**
 * Starting templates shown until the owner writes the real page in the admin.
 * They describe how the store software works and use only configured settings. They are
 * not legal advice, and the store owner must review them before launch.
 */
export const pageTitles: Record<string, string> = {
  about: "আমাদের সম্পর্কে",
  contact: "যোগাযোগ",
  faq: "সাধারণ জিজ্ঞাসা",
  "shipping-policy": "ডেলিভারি নীতি",
  "return-refund-policy": "রিটার্ন ও রিফান্ড নীতি",
  "privacy-policy": "গোপনীয়তা নীতি",
  terms: "শর্তাবলি",
};

export function defaultPage(slug: string, brand: Brand, zones: DeliveryZone[]): Block[] {
  // Every charge here comes from the same delivery zones the cart and checkout use.
  const zoneLines = zones.map(
    (z) =>
      `${z.name}: ${formatBDT(z.base_fee)}, সাধারণত ${bnNum(z.min_days)}-${bnNum(z.max_days)} দিন${z.free_shipping_threshold ? `। ${formatBDT(z.free_shipping_threshold)}-এর বেশি অর্ডারে ডেলিভারি ফ্রি` : ""}।`,
  );
  const contact = [
    brand.contact.phone && `ফোন: ${brand.contact.phone}`,
    brand.contact.whatsapp && `হোয়াটসঅ্যাপ: ${brand.contact.whatsapp}`,
    `ইমেইল: ${brand.contact.email}`,
    `ঠিকানা: ${brand.contact.address}`,
    `সময়: ${brand.contact.hours}`,
  ].filter(Boolean) as string[];

  switch (slug) {
    case "about":
      return [
        { type: "paragraph", text: `${brand.name} বাংলাদেশের একটি অনলাইন শপ। ${brand.tagline}` },
        { type: "paragraph", text: "আমরা দেশের ৬৪ জেলায় ডেলিভারি দিই, আর সব জায়গায় ক্যাশ অন ডেলিভারি সুবিধা আছে।" },
      ];
    case "contact":
      return [
        {
          type: "paragraph",
          text: "অর্ডার বা পণ্য নিয়ে কোনো প্রশ্ন? নিচের যেকোনো উপায়ে যোগাযোগ করুন। অর্ডার নম্বর হাতের কাছে রাখুন।",
        },
        { type: "list", items: contact },
      ];
    case "faq":
      return [
        {
          type: "faq",
          question: "কীভাবে অর্ডার করব?",
          answer:
            "পণ্য কার্টে যোগ করে চেকআউটে যান। নাম, মোবাইল নম্বর ও ডেলিভারির ঠিকানা দিয়ে পেমেন্টের উপায় বাছুন। অ্যাকাউন্ট খোলার দরকার নেই।",
        },
        {
          type: "faq",
          question: "ক্যাশ অন ডেলিভারিতে কি টাকা দেওয়া যায়?",
          answer:
            "হ্যাঁ। পার্সেল হাতে পেয়ে ডেলিভারিম্যানকে টাকা দিন। বেশি দামের কিছু অর্ডারে ডেলিভারি চার্জ আগে দিতে হতে পারে; চেকআউটে তা জানানো হবে।",
        },
        {
          type: "faq",
          question: "ডেলিভারি চার্জ কত আর কত দিন লাগে?",
          answer: zoneLines.join(" ") || "চেকআউটে ডেলিভারি চার্জ দেখানো হয়।",
        },
        {
          type: "faq",
          question: "অর্ডার কীভাবে ট্র্যাক করব?",
          answer: "\"অর্ডার ট্র্যাক করুন\" পাতায় অর্ডার নম্বর ও অর্ডারে দেওয়া মোবাইল নম্বর দিন।",
        },
        {
          type: "faq",
          question: "পণ্য কি ফেরত দেওয়া যায়?",
          answer: "হ্যাঁ। রিটার্ন নীতিতে বলা সময়ের মধ্যে, পণ্য অব্যবহৃত ও আসল প্যাকেটে থাকলে ফেরত দেওয়া যায়।",
        },
      ];
    case "shipping-policy":
      return [
        { type: "paragraph", text: "আমাদের কুরিয়ার পার্টনারদের মাধ্যমে বাংলাদেশের প্রতিটি জেলায় ডেলিভারি দেওয়া হয়।" },
        { type: "heading", text: "ডেলিভারি চার্জ ও সময়" },
        {
          type: "list",
          items: zoneLines.length ? zoneLines : ["অর্ডার নিশ্চিত করার আগে চেকআউটে ডেলিভারি চার্জ দেখানো হয়।"],
        },
        {
          type: "paragraph",
          text: "অর্ডার নিশ্চিত হওয়ার পর থেকে কর্মদিবস হিসেবে সময় গণনা করা হয়। বড় পণ্যে বাড়তি ডেলিভারি চার্জ লাগতে পারে, যা পণ্যের পাতায় ও চেকআউটে দেখানো হয়।",
        },
        { type: "heading", text: "অর্ডার নিশ্চিতকরণ" },
        {
          type: "paragraph",
          text: "ক্যাশ অন ডেলিভারি অর্ডার পাঠানোর আগে আমরা ফোন করে নিশ্চিত হতে পারি। যোগাযোগ করা না গেলে অর্ডারটি স্থগিত বা বাতিল হতে পারে।",
        },
      ];
    case "return-refund-policy":
      return [
        {
          type: "paragraph",
          text: "অর্ডারে কোনো সমস্যা হলে ডেলিভারির ৭ দিনের মধ্যে অর্ডার নম্বর ও পণ্যের ছবিসহ আমাদের জানান।",
        },
        { type: "heading", text: "যেসব পণ্য ফেরত দেওয়া যায়" },
        {
          type: "list",
          items: [
            "যে পণ্য ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা অর্ডারের সাথে না মিলে এসেছে।",
            "অব্যবহৃত পণ্য, আসল প্যাকেট, ট্যাগ ও সব অ্যাক্সেসরিজসহ।",
            "স্বাস্থ্যগত কারণে অন্তর্বাস ও খোলা পার্সোনাল কেয়ার পণ্যের মতো কিছু পণ্য ফেরত নেওয়া হয় না।",
          ],
        },
        { type: "heading", text: "রিফান্ড" },
        {
          type: "paragraph",
          text: "পণ্য হাতে পেয়ে যাচাইয়ের পর যে মাধ্যমে পেমেন্ট করেছিলেন সেখানে টাকা ফেরত দেওয়া হয়। ক্যাশ অন ডেলিভারি অর্ডারে আপনার বিকাশ বা নগদ নম্বরে রিফান্ড দেওয়া হয়। রিফান্ড অনুমোদনের সময় সম্ভাব্য সময় জানিয়ে দেওয়া হবে।",
        },
      ];
    case "privacy-policy":
      return [
        { type: "paragraph", text: `${brand.legalName} কী তথ্য সংগ্রহ করে এবং কেন, এই নীতিতে তা বলা হয়েছে।` },
        { type: "heading", text: "যে তথ্য আমরা সংগ্রহ করি" },
        {
          type: "list",
          items: [
            "অর্ডার ডেলিভারি ও যোগাযোগের জন্য আপনার নাম, মোবাইল নম্বর, ইমেইল ও ঠিকানা।",
            "অর্ডার ও পেমেন্টের অবস্থা। আপনার কার্ড বা মোবাইল ওয়ালেটের পিন আমরা কখনো দেখি না বা রাখি না।",
            "আপনার সম্মতি থাকলে কুকি ও পিক্সেলের মাধ্যমে ব্রাউজিং ও বিজ্ঞাপনের তথ্য, আমাদের মার্কেটিং মাপতে ও উন্নত করতে।",
          ],
        },
        { type: "heading", text: "আপনার পছন্দ" },
        {
          type: "list",
          items: [
            "যেকোনো সময় মার্কেটিং বার্তা থেকে আনসাবস্ক্রাইব করতে পারেন।",
            "কুকি ব্যানার থেকে অপ্রয়োজনীয় কুকি বন্ধ করতে পারেন।",
            `${brand.contact.email}-এ যোগাযোগ করে আপনার তথ্য সংশোধন বা মুছে ফেলার অনুরোধ করতে পারেন।`,
          ],
        },
      ];
    case "terms":
      return [
        {
          type: "paragraph",
          text: `এই ওয়েবসাইট ব্যবহার করে ও অর্ডার দিয়ে আপনি ${brand.legalName}-এর এই শর্তাবলিতে সম্মত হচ্ছেন।`,
        },
        {
          type: "list",
          items: [
            "সব দাম বাংলাদেশি টাকায়।",
            "পণ্য স্টকে না থাকলে, ভুল দাম দেখানো হলে বা প্রতারণার সন্দেহ হলে আমরা অর্ডার বাতিল করতে পারি। আগে পেমেন্ট করে থাকলে পুরো টাকা ফেরত দেওয়া হবে।",
            "পণ্যের ছবি বোঝানোর জন্য। স্ক্রিনভেদে রং সামান্য আলাদা লাগতে পারে।",
            "ডেলিভারি, রিটার্ন ও রিফান্ড আমাদের ডেলিভারি নীতি এবং রিটার্ন ও রিফান্ড নীতি অনুযায়ী হবে।",
          ],
        },
      ];
    default:
      return [];
  }
}
