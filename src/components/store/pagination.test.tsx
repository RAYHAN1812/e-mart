import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pagination } from "./pagination";

const to = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

describe("Pagination", () => {
  it("keeps the filters of a list and leaves ?page out for the first page", () => {
    render(<Pagination page={2} total={60} perPage={24} basePath="/products" params={{ sort: "best", page: "2" }} />);
    expect(to("1")).toBe("/products?sort=best");
    expect(to("3")).toBe("/products?sort=best&page=3");
    expect(screen.getByRole("link", { name: "2" })).toHaveAttribute("aria-current", "page");
  });

  it("opens the home page at its product list", () => {
    render(<Pagination page={2} total={60} perPage={18} basePath="/" anchor="all-products" />);
    expect(to("Previous")).toBe("/#all-products");
    expect(to("Next")).toBe("/?page=3#all-products");
  });

  it("shows nothing for a single page", () => {
    const { container } = render(<Pagination page={1} total={18} perPage={18} basePath="/products" />);
    expect(container).toBeEmptyDOMElement();
  });
});
