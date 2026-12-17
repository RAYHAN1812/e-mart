import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
  it("links to the product page", () => {
    render(<ProductCard product={base} />);
    expect(screen.getByRole("link", { name: "Test kettle" })).toHaveAttribute("href", "/products/x");
  });
  it("has one order button: a link to the product when there are options, a button otherwise", () => {
    const { rerender } = render(<ProductCard product={{ ...base, variantId: "v1", variantCount: 1 }} />);
    expect(screen.getByRole("button", { name: /অপশন বেছে অর্ডার করুন/ })).toBeInTheDocument();
    rerender(<ProductCard product={{ ...base, variantId: "v1", variantCount: 3 }} />);
    expect(screen.getByRole("link", { name: /অপশন বেছে অর্ডার করুন/ })).toHaveAttribute("href", "/products/x");
    expect(screen.queryByRole("button", { name: /wishlist/i })).toBeNull();
  });
});
