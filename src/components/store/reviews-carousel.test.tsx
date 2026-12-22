import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewsCarousel } from "./reviews-carousel";

const item = (n: number) => ({
  id: `id-${n}`,
  customer_name: `Name ${n}`,
  location: "Dhaka",
  body: `Review text ${n}`,
  rating: 4,
  photo_path: null,
});

describe("ReviewsCarousel", () => {
  it("shows name, text and star rating, with no verification claim", () => {
    render(<ReviewsCarousel title="Customer Reviews" items={[item(1), item(2)]} />);
    expect(screen.getByText("Name 1")).toBeInTheDocument();
    expect(screen.getByText(/Review text 2/)).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /4 out of 5/i }).length).toBe(2);
    expect(screen.queryByText(/verified/i)).toBeNull();
  });
  it("hides carousel buttons for a single review", () => {
    render(<ReviewsCarousel title="Customer Reviews" items={[item(1)]} />);
    expect(screen.queryByLabelText("Next reviews")).toBeNull();
  });
});
