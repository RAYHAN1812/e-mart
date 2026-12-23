import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { defaultGridLook } from "@/lib/ui-settings/defaults";
import { ProductCard } from "./product-card";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const base = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "x",
  name: "Test kettle",
  imageUrl: "/samples/kettle.jpg",
  imageAlt: "Kettle",
  price: 165000,
  stock: 10,
};

describe("ProductCard", () => {
  it("shows sale price, original price and discount", () => {
    render(<ProductCard product={{ ...base, compareAt: 199000 }} />);
    expect(screen.getByText("৳1,650")).toBeInTheDocument();
    expect(screen.getByText("৳1,990")).toBeInTheDocument();
    expect(screen.getByText("17% off")).toBeInTheDocument();
  });
  it("flags out of stock and low stock", () => {
    const { rerender } = render(<ProductCard product={{ ...base, stock: 0 }} />);
    expect(screen.getByText("Out of stock")).toBeInTheDocument();
    rerender(<ProductCard product={{ ...base, stock: 2 }} />);
    expect(screen.getByText("Only 2 left")).toBeInTheDocument();
  });
  it("keeps the open order form when its order sold the last piece, and hides the order button", () => {
    const one = { ...base, variantId: "v1", variantCount: 1, stock: 1 };
    const { rerender } = render(<ProductCard product={one} />);
    fireEvent.click(screen.getByRole("button", { name: /^অর্ডার করুন/ }));
    const form = screen.getByRole("dialog", { name: "চেকআউট" });
    rerender(<ProductCard product={{ ...one, stock: 0 }} />);
    expect(screen.getByRole("dialog", { name: "চেকআউট" })).toBe(form);
    fireEvent.click(screen.getByRole("button", { name: "বন্ধ করুন" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: /^অর্ডার করুন/ })).toBeNull();
  });
  it("links to the product page", () => {
    render(<ProductCard product={base} />);
    expect(screen.getByRole("link", { name: "Test kettle" })).toHaveAttribute("href", "/product/x");
  });
  it("has one order button: a link to the product when there are options, a button otherwise", () => {
    const { rerender } = render(<ProductCard product={{ ...base, variantId: "v1", variantCount: 1 }} />);
    expect(screen.getByRole("button", { name: /অর্ডার করুন/ })).toBeInTheDocument();
    rerender(<ProductCard product={{ ...base, variantId: "v1", variantCount: 3 }} />);
    expect(screen.getByRole("link", { name: /অর্ডার করুন/ })).toHaveAttribute("href", "/product/x");
    expect(screen.queryByRole("button", { name: /wishlist/i })).toBeNull();
  });
  it("applies a saved look to the card, title, prices and order button without changing the data", () => {
    const look = {
      ...defaultGridLook,
      card: { ...defaultGridLook.card, bg: "#fafafa", radius: 20 },
      price: { ...defaultGridLook.price, sale: { size: 26, weight: 800 as const, color: "#cc0000" } },
      button: { ...defaultGridLook.button, bg: "#112233", fg: "#ffffff", radius: 30 },
    };
    const { container } = render(
      <ProductCard product={{ ...base, compareAt: 199000, variantId: "v1", variantCount: 1 }} look={look} />,
    );
    expect(container.querySelector("article")).toHaveStyle({ borderRadius: "20px", backgroundColor: "#fafafa" });
    // The size comes from the list, which sets --ps for phones and for larger screens.
    expect(screen.getByText("৳1,650").style.fontSize).toBe("var(--ps)");
    expect(screen.getByText("৳1,650")).toHaveStyle({ color: "#cc0000" });
    expect(screen.getByText("৳1,990").tagName).toBe("S");
    expect(screen.getByRole("button", { name: /অর্ডার করুন/ })).toHaveStyle({
      backgroundColor: "#112233",
      borderRadius: "30px",
    });
  });
  it("keeps the built-in look when no look is saved", () => {
    const { container } = render(<ProductCard product={base} look={null} />);
    expect(container.querySelector("article")?.getAttribute("style")).toBeNull();
  });
});
