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
