import type { LayoutSection } from "@/lib/landing/config";
import { blankSection } from "@/lib/landing/layout";
import { makeId } from "./form-bits";

type Template = { id: string; name: string; make: () => LayoutSection };
const from = (type: LayoutSection["type"], over: Partial<LayoutSection>): LayoutSection => ({
  ...blankSection(type, makeId(type)),
  ...over,
});

/** Ready-made sections. Their text states only what the shop already does and can be edited freely. */
export const SECTION_TEMPLATES: Template[] = [
  {
    id: "how-to-order",
    name: "How to order (3 steps)",
    make: () =>
      from("text", {
        title: "কীভাবে অর্ডার করবেন",
        body_html:
          "<ol><li>ফর্মে আপনার নাম, মোবাইল নম্বর ও ঠিকানা লিখুন</li><li>আমরা ফোন করে অর্ডার নিশ্চিত করব</li><li>পণ্য হাতে পেয়ে মূল্য পরিশোধ করুন</li></ol>",
        button_label: "অর্ডার করুন",
        button_url: "#order",
      }),
  },
  {
    id: "offer-strip",
    name: "Coloured offer strip",
    make: () => {
      const s = from("text", {
        title: "আপনার অফারের কথা এখানে লিখুন",
        button_label: "অর্ডার করুন",
        button_url: "#order",
      });
      return { ...s, style: { ...s.style, bg_color: "#006B43", text_color: "#FFFFFF" } };
    },
  },
  {
    id: "returns",
    name: "Delivery and returns link",
    make: () =>
      from("text", {
        title: "ডেলিভারি এবং রিটার্ন পলিসি",
        body_html: "<p>অর্ডার করার আগে আমাদের রিটার্ন পলিসি দেখে নিন।</p>",
        button_label: "পলিসি দেখুন",
        button_url: "/return-refund-policy",
      }),
  },
  {
    id: "best",
    name: "Best sellers (from real orders)",
    make: () => from("products", { title: "Best sellers", product_source: "best" }),
  },
  {
    id: "new",
    name: "New arrivals",
    make: () => from("products", { title: "New arrivals", product_source: "newest" }),
  },
];
