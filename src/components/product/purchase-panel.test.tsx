// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const cart = vi.hoisted(() => ({ addToCart: vi.fn(), setBuyNow: vi.fn() }));
vi.mock("@/lib/stores/cart", () => cart);
vi.mock("@/lib/stores/lists", () => ({ rememberViewed: () => undefined }));
vi.mock("@/lib/stores/toast", () => ({ showToast: () => undefined }));
const orderStart = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tracking/data-layer", () => ({
  track: () => undefined,
  trackOrderStart: orderStart,
  takaOf: (n: number) => n / 100,
}));

import { PurchasePanel } from "./purchase-panel";

const variant = (id: string, title: string, price: number, over: Record<string, unknown> = {}) => ({
  id,
  sku: id,
  title,
  options: { Package: title },
  price,
  compare_at_price: null,
  is_default: false,
  position: 0,
  available: 10,
  ...over,
});

const panel = (variants: ReturnType<typeof variant>[], packageSelect = true) => (
  <PurchasePanel
    productId="p1"
    name="Mug"
    variants={variants}
    flash={[]}
    packageSelect={packageSelect}
    heading={<h1>Mug</h1>}
    gallery={<div />}
    details={<div />}
  />
);

beforeEach(() => {
  push.mockReset();
  cart.addToCart.mockReset();
  cart.setBuyNow.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const count = (text: string) => screen.queryAllByText(text).length;

it("reports add_to_cart from the order button with the chosen package, and nothing before one is chosen", () => {
  orderStart.mockReset();
  render(panel([variant("a", "One", 49900), variant("b", "Two", 89900)]));
  const order = () => fireEvent.click(screen.getAllByRole("button", { name: /অর্ডার করুন/ })[0]!);
  order();
  expect(orderStart).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole("radio")[1]!);
  order();
  expect(orderStart).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ item_id: "p1", item_name: "Mug", item_variant: "Two", price: 899, quantity: 1 }),
  );
  expect(push).toHaveBeenCalledWith("/checkout?now=1");
});

describe("package selection", () => {
  it("shows no product price and pre-selects nothing, even for a package marked as default", () => {
    const { container } = render(
      panel([variant("a", "১ পিস", 49900, { is_default: true }), variant("b", "২ পিস", 89900)]),
    );
    // Each price appears only inside its own package card, never as the product price.
    expect(count("৳499")).toBe(1);
    expect(count("৳899")).toBe(1);
    // The words stand once on the page, as the heading of the packages; besides that only in the phone's buy bar.
    expect(count("প্যাকেজ নির্বাচন করুন *")).toBe(1);
    expect(count("প্যাকেজ নির্বাচন করুন")).toBe(1);
    expect(container.querySelectorAll('[aria-pressed="true"], [aria-checked="true"], input:checked').length).toBe(0);
  });

  it("blocks ordering without a package and says so in Bangla", () => {
    render(panel([variant("a", "১ পিস", 49900), variant("b", "২ পিস", 89900)]));
    fireEvent.click(screen.getAllByRole("button", { name: /অর্ডার করুন/ })[0]!);
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("অর্ডার করার আগে একটি প্যাকেজ নির্বাচন করুন।");
    fireEvent.click(screen.getAllByRole("button", { name: /কার্টে যোগ করুন/ })[0]!);
    expect(cart.addToCart).not.toHaveBeenCalled();
  });

  it("shows the chosen package's price, updates it on change, and takes that exact variant to the checkout", async () => {
    render(panel([variant("a", "১ পিস", 49900), variant("b", "২ পিস", 89900)]));
    fireEvent.click(screen.getByText("১ পিস").closest("button")!);
    expect(count("৳499")).toBeGreaterThan(1); // card + product price
    expect(count("৳899")).toBe(1);
    expect(count("প্যাকেজ নির্বাচন করুন")).toBe(0);
    fireEvent.click(screen.getByText("২ পিস").closest("button")!);
    expect(count("৳899")).toBeGreaterThan(1);
    expect(count("৳499")).toBe(1);
    fireEvent.click(screen.getAllByRole("button", { name: /অর্ডার করুন/ })[0]!);
    expect(cart.setBuyNow).toHaveBeenCalledWith({ variantId: "b", productId: "p1", quantity: 1 });
    expect(push).toHaveBeenCalledWith("/checkout?now=1");
    expect(cart.addToCart).not.toHaveBeenCalled();
  });

  it("also requires a choice when there is only one package", async () => {
    render(panel([variant("a", "১ পিস", 49900)]));
    expect(count("৳499")).toBe(1);
    fireEvent.click(screen.getAllByRole("button", { name: /অর্ডার করুন/ })[0]!);
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("১ পিস").closest("button")!);
    fireEvent.click(screen.getAllByRole("button", { name: /অর্ডার করুন/ })[0]!);
    expect(cart.setBuyNow).toHaveBeenCalledWith({ variantId: "a", productId: "p1", quantity: 1 });
  });

  it("a sold-out package cannot be ordered", () => {
    render(panel([variant("a", "১ পিস", 49900, { available: 0 }), variant("b", "২ পিস", 89900)]));
    const sold = screen.getByText(/১ পিস/).closest("button")!;
    if (!(sold as HTMLButtonElement).disabled) fireEvent.click(sold);
    fireEvent.click(screen.getAllByRole("button", { name: /অর্ডার করুন/ })[0]!);
    expect(push).not.toHaveBeenCalled();
  });

  it("moves between the packages with the arrow keys, skipping one that is sold out", () => {
    render(
      panel([
        variant("a", "১ পিস", 49900),
        variant("b", "২ পিস", 89900, { available: 0 }),
        variant("c", "৩ পিস", 129900),
      ]),
    );
    const [a, , c] = screen.getAllByRole("radio");
    // One package is in the tab order; nothing is chosen yet.
    expect(screen.getAllByRole("radio").map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    a.focus();
    fireEvent.keyDown(a, { key: "ArrowDown" });
    expect(document.activeElement).toBe(c);
    expect(c.getAttribute("aria-checked")).toBe("true");
    expect(c.tabIndex).toBe(0);
    fireEvent.keyDown(c, { key: "ArrowDown" });
    expect(a.getAttribute("aria-checked")).toBe("true");
  });
});
