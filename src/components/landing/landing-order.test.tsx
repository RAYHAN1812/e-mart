import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PricingTier } from "@/lib/landing/config";
import { LandingOrder } from "./landing-order";

// The preview draws the real order form, which holds on to the page's router.
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const variant = (id: string, available: number, free_from: number | null = null, is_default = false) => ({
  id,
  title: id,
  price: 100_000,
  compare_at_price: null,
  available,
  free_from,
  is_default,
});
const tier = (label: string, variant_id: string, quantity: number, more: Partial<PricingTier> = {}): PricingTier => ({
  id: label,
  label,
  subtitle: "",
  badge: "",
  variant_id,
  quantity,
  price: null,
  original_price: null,
  free_delivery_badge: false,
  free_delivery: false,
  is_default: false,
  enabled: true,
  ...more,
});
const show = (variants: ReturnType<typeof variant>[], tiers: PricingTier[] = []) =>
  render(
    <LandingOrder
      variants={variants}
      tiers={tiers}
      pricingMode={tiers.length ? "pax" : "regular"}
      methods={{}}
      slug="page"
      preview
    />,
  );
const pack = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

describe("landing page packages", () => {
  it("promise free delivery only where checkout gives it, even on an older page that still has the switch on", () => {
    show([variant("a", 9, 3)], [tier("One", "a", 1, { free_delivery_badge: true }), tier("Three", "a", 3)]);
    expect(pack("One")).not.toHaveTextContent("ফ্রি ডেলিভারি");
    expect(pack("Three")).toHaveTextContent("ফ্রি ডেলিভারি");
    expect(screen.getAllByText("ফ্রি ডেলিভারি")).toHaveLength(1);
    fireEvent.click(pack("Three"));
    expect(screen.getAllByText("ফ্রি ডেলিভারি")).toHaveLength(2);
    expect(screen.getByText("3 × ৳1,000")).toBeInTheDocument();
  });

  it("say why one can't be chosen, and start on one that can", () => {
    show(
      [variant("a", 2), variant("b", 0)],
      [tier("Three", "a", 3, { is_default: true }), tier("Gone", "b", 1), tier("Two", "a", 2)],
    );
    expect(pack("Three")).toBeDisabled();
    expect(pack("Three")).toHaveTextContent("পর্যাপ্ত স্টক নেই");
    expect(pack("Gone")).toBeDisabled();
    expect(pack("Gone")).toHaveTextContent("স্টক শেষ");
    expect(pack("Two")).toHaveAttribute("aria-pressed", "true");
  });

  it("say so when nothing is left", () => {
    show([variant("a", 0)]);
    expect(screen.getByText("দুঃখিত, পণ্যটি এখন স্টকে নেই।")).toBeInTheDocument();
  });

  it("with a price staff wrote show exactly that, whatever the product costs", () => {
    show(
      [variant("other", 9), variant("main", 9, null, true)],
      [
        tier("Family", "", 3, { price: 79_900, original_price: 120_000, badge: "Popular", subtitle: "For a month" }),
        tier("Plain", "", 1, { price: 30_000, is_default: true }),
      ],
    );
    expect(pack("Plain")).toHaveAttribute("aria-pressed", "true");
    // Nothing is added to a pack whose optional fields are empty.
    expect(pack("Plain").textContent).toBe("Plain৳300");
    expect(pack("Family")).toHaveTextContent("Popular");
    expect(pack("Family")).toHaveTextContent("For a month");
    expect(pack("Family")).toHaveTextContent("৳799");
    expect(pack("Family")).toHaveTextContent("৳1,200");
    fireEvent.click(pack("Family"));
    expect(screen.getByText("Family • 3 পিস")).toBeInTheDocument();
  });
});

describe("add_to_cart on a landing page", () => {
  type Sent = { event?: string; ecommerce?: Record<string, unknown> };
  const sent = () =>
    ((window as unknown as { dataLayer?: Sent[] }).dataLayer ?? []).filter((e) => e.event === "add_to_cart");
  const page = (slug: string, preview = false) => (
    <LandingOrder
      variants={[variant("a", 9)]}
      tiers={[tier("One", "a", 1), tier("Three", "a", 3, { price: 270_000 })]}
      pricingMode="pax"
      methods={{}}
      slug={slug}
      product={{ id: "105", name: "Lamp", category: "Home" }}
      preview={preview}
    />
  );
  it("is sent once, with the chosen pack, when the shopper turns to the form", () => {
    (window as unknown as { dataLayer: Sent[] }).dataLayer = [];
    render(page("start"));
    expect(sent()).toHaveLength(0);
    fireEvent.click(pack("Three"));
    expect(sent()).toHaveLength(0);
    fireEvent.focus(document.querySelector("#co-name")!);
    fireEvent.focus(document.querySelector("#co-phone")!);
    expect(sent()).toHaveLength(1);
    expect(sent()[0].ecommerce).toMatchObject({
      value: 2700,
      content_ids: ["105"],
      num_items: 3,
      items: [
        { item_id: "105", item_name: "Lamp", item_category: "Home", item_variant: "Three", price: 900, quantity: 3 },
      ],
    });
  });
  it("is never sent from the staff preview", () => {
    (window as unknown as { dataLayer: Sent[] }).dataLayer = [];
    render(page("look", true));
    fireEvent.focus(document.querySelector("#co-name")!);
    expect(sent()).toHaveLength(0);
  });
});
