import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PricingTier } from "@/lib/landing/config";
import { LandingOrder } from "./landing-order";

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
      ctaLabel="Order"
      preview
    />,
  );
const pack = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

describe("landing page packages", () => {
  it("promise free delivery only where checkout gives it, even on an older page that still has the switch on", () => {
    show([variant("a", 9, 3)], [tier("One", "a", 1, { free_delivery_badge: true }), tier("Three", "a", 3)]);
    expect(pack("One")).not.toHaveTextContent("Free Delivery");
    expect(pack("Three")).toHaveTextContent("Free Delivery");
    expect(screen.queryByText("Free Delivery Included")).toBeNull();
    fireEvent.click(pack("Three"));
    expect(screen.getByText("Free Delivery Included")).toBeInTheDocument();
    expect(screen.getByText("3 × ৳1,000")).toBeInTheDocument();
  });

  it("say why one can't be chosen, and start on one that can", () => {
    show(
      [variant("a", 2), variant("b", 0)],
      [tier("Three", "a", 3, { is_default: true }), tier("Gone", "b", 1), tier("Two", "a", 2)],
    );
    expect(pack("Three")).toBeDisabled();
    expect(pack("Three")).toHaveTextContent("Not enough in stock");
    expect(pack("Gone")).toBeDisabled();
    expect(pack("Gone")).toHaveTextContent("Out of stock");
    expect(pack("Two")).toHaveAttribute("aria-pressed", "true");
  });

  it("say so when nothing is left", () => {
    show([variant("a", 0)]);
    expect(screen.getByText("Sorry, this product is out of stock.")).toBeInTheDocument();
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
    expect(screen.getByText("Family • 3 pcs")).toBeInTheDocument();
  });
});
