import { describe, expect, it } from "vitest";
import { defaultBrand } from "@/config/brand";
import { UNFINISHED_DAYS } from "@/lib/checkout/retention";
import { blocksToText } from "./blocks";
import { defaultPage, pageTitles } from "./default-pages";

const zone = (name: string, min_days: number, max_days: number) =>
  ({ id: name, name, base_fee: 10000, min_days, max_days, free_shipping_threshold: null }) as never;
const zones = [zone("Inside Dhaka city", 1, 2), zone("Outside Dhaka", 3, 5)];
const text = (slug: string) => blocksToText(defaultPage(slug, defaultBrand, zones));

describe("starting texts of the information pages", () => {
  it("every page has one", () => {
    for (const slug of Object.keys(pageTitles)) expect(text(slug).length, slug).toBeGreaterThan(60);
  });

  it("delivery times are the ones the checkout uses, in English and in the Bangla terms", () => {
    expect(text("shipping-policy")).toContain("Outside Dhaka: ৳100, usually 3 to 5 days");
    expect(text("terms")).toContain("ঢাকা সিটির ভেতরে: ১-২ কর্মদিবস।");
    expect(text("terms")).toContain("ঢাকার বাইরে: ৩-৫ কর্মদিবস।");
    expect(text("terms")).not.toContain("২-৪");
  });

  it("the terms carry each shop's own name and its own delivery charges", () => {
    const terms = (name: string, freeFrom: number | null) =>
      blocksToText(
        defaultPage("terms", { ...defaultBrand, name }, [
          {
            ...(zone("Inside Dhaka city", 1, 2) as object),
            base_fee: 7000,
            free_shipping_threshold: freeFrom,
          } as never,
          zone("Dhaka suburbs", 2, 3),
          zone("Outside Dhaka", 3, 5),
        ]),
      );
    const free = terms("First Shop", 150000);
    expect(free).toContain("## First Shop-এর সেবা ব্যবহারের শর্তাবলী");
    expect(free).toContain(
      "- ঢাকা সিটির ভেতরে: ৳70। ৳1,500 বা তার বেশি টাকার অর্ডারে ডেলিভারি ফ্রি।\n- ঢাকার আশেপাশে: ৳100।\n- ঢাকার বাইরে: ৳100।",
    );
    const noFree = terms("Second Shop", null);
    expect(noFree).toContain("- ঢাকা সিটির ভেতরে: ৳70।\n");
    expect(noFree).not.toContain("ফ্রি");
    expect(noFree).not.toContain("First Shop");
    // Without zones there is no charge to name, and the page still says where it is shown.
    const none = blocksToText(defaultPage("terms", defaultBrand, []));
    expect(none).not.toContain("৳");
    expect(none).toContain("চেকআউট পেজে অর্ডার করার আগেই দেখানো হয়");
  });

  it("the return page and the questions say the same as section 4 of the terms", () => {
    expect(text("terms")).toContain("ছবি এবং বর্ণনার সাথে পণ্যের মিল থাকলে পণ্য ফেরত নেওয়া হবে না");
    expect(text("return-refund-policy")).toContain("can't be returned for a refund. You can exchange it");
    expect(text("faq")).toContain("can be exchanged for one of the same or a higher price");
  });

  it("the privacy page names everyone who gets customer data and what is kept without an order", () => {
    const page = text("privacy-policy");
    for (const who of ["Steadfast", "FraudChecker.link", "Vercel", "Supabase", "Google and Meta", "courier"])
      expect(page).toContain(who);
    expect(page).toContain("start an order but don't finish it");
    expect(page).toContain(`didn't finish is deleted ${UNFINISHED_DAYS} days after your last change`);
    expect(page).toContain("random number");
  });

  it("promises nothing the shop doesn't do", () => {
    const all = Object.keys(pageTitles).map(text).join("\n");
    // There is no advance payment, and no message is sent automatically after an order.
    expect(all).not.toMatch(/advance|confirmation (SMS|email)/i);
  });
});
