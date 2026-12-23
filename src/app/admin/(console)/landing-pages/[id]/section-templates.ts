import { DEFAULT_SECTION_STYLE, sectionItemSchema, type LayoutSection, type SectionItem } from "@/lib/landing/config";
import { blankSection } from "@/lib/landing/layout";
import { makeId } from "./form-bits";

type Template = { id: string; name: string; make: () => LayoutSection };
const from = (type: LayoutSection["type"], over: Partial<LayoutSection>): LayoutSection => ({
  ...blankSection(type, makeId(type)),
  ...over,
});

const item = (over: Partial<SectionItem>): SectionItem => ({
  ...sectionItemSchema.parse({ id: makeId("item") }),
  ...over,
});

/** Ready-made sections. Their text states only what the shop already does and can be edited freely. */
export const SECTION_TEMPLATES: Template[] = [
  {
    id: "how-to-order",
    name: "How to order (3 steps)",
    make: () =>
      from("steps", {
        title: "কীভাবে অর্ডার করবেন",
        variant: "icons",
        items: [
          item({ icon: "edit", title: "ফর্ম পূরণ করুন", text: "আপনার নাম, মোবাইল নম্বর ও ঠিকানা লিখুন" }),
          item({ icon: "phone", title: "অর্ডার নিশ্চিত করুন", text: "আমরা ফোন করে অর্ডার নিশ্চিত করব" }),
          item({ icon: "wallet", title: "পণ্য বুঝে নিন", text: "পণ্য হাতে পেয়ে মূল্য পরিশোধ করুন" }),
        ],
        button_label: "অর্ডার করুন",
        button_url: "#order",
        style: { ...DEFAULT_SECTION_STYLE, cols_desktop: 3 },
      }),
  },
  {
    id: "how-to-use",
    name: "How to use",
    make: () => from("steps", { title: "ব্যবহারের নিয়ম", items: [item({}), item({}), item({})] }),
  },
  {
    id: "delivery-info",
    name: "Delivery and cash on delivery",
    make: () =>
      from("cards", {
        title: "ডেলিভারি ও পেমেন্ট",
        items: [
          item({ icon: "truck", title: "সারা দেশে হোম ডেলিভারি" }),
          item({ icon: "wallet", title: "ক্যাশ অন ডেলিভারি", text: "পণ্য হাতে পেয়ে মূল্য পরিশোধ করুন" }),
        ],
        style: { ...DEFAULT_SECTION_STYLE, cols_desktop: 2 },
      }),
  },
  {
    id: "guarantee",
    name: "Guarantee (write your own)",
    make: () => {
      const s = from("cards", { items: [item({ icon: "shield" })] });
      return { ...s, style: { ...s.style, cols_mobile: 1, cols_tablet: 1, cols_desktop: 1, width: "narrow" } };
    },
  },
  {
    id: "icon-grid",
    name: "Icon and text grid",
    make: () =>
      from("cards", {
        items: [item({ icon: "check" }), item({ icon: "star" }), item({ icon: "truck" }), item({ icon: "shield" })],
        style: { ...DEFAULT_SECTION_STYLE, cols_mobile: 2, cols_tablet: 2, cols_desktop: 4 },
      }),
  },
  {
    id: "two-cards",
    name: "Cards in two columns",
    make: () =>
      from("cards", {
        items: [item({}), item({})],
        style: { ...DEFAULT_SECTION_STYLE, cols_mobile: 1, cols_tablet: 2, cols_desktop: 2 },
      }),
  },
  {
    id: "three-cards",
    name: "Cards in three columns",
    make: () =>
      from("cards", {
        items: [item({}), item({}), item({})],
        style: { ...DEFAULT_SECTION_STYLE, cols_mobile: 1, cols_tablet: 3, cols_desktop: 3 },
      }),
  },
  { id: "image-text", name: "Picture left, text right", make: () => from("split", { variant: "auto" }) },
  { id: "text-image", name: "Text left, picture right", make: () => from("split", { variant: "right" }) },
  { id: "full-image", name: "Edge to edge picture", make: () => from("image", { variant: "full" }) },
  {
    id: "image-cta",
    name: "Picture with an order button",
    make: () => from("image", { button_label: "অর্ডার করুন", button_url: "#order" }),
  },
  {
    id: "related",
    name: "Related products",
    make: () => from("products", { title: "Related products", product_source: "related" }),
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
