import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductInfoLines } from "./info-lines";

describe("ProductInfoLines", () => {
  it("renders nothing when both lines are blank, missing or whitespace", () => {
    for (const props of [
      {},
      { statusLine: "", estimatedDeliveryLine: "" },
      { statusLine: "  ", estimatedDeliveryLine: null },
    ]) {
      const { container, unmount } = render(<ProductInfoLines {...props} />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
  it("shows only the populated line with its label", () => {
    const { rerender } = render(<ProductInfoLines statusLine="স্টকে আছে" estimatedDeliveryLine="" />);
    expect(screen.getByText("বর্তমান অবস্থা: স্টকে আছে")).toBeInTheDocument();
    expect(screen.queryByText(/আনুমানিক ডেলিভারি/)).toBeNull();
    rerender(<ProductInfoLines statusLine="" estimatedDeliveryLine="৩–৫ দিন" />);
    expect(screen.queryByText(/বর্তমান অবস্থা/)).toBeNull();
    expect(screen.getByText("আনুমানিক ডেলিভারি: ৩–৫ দিন")).toBeInTheDocument();
  });
  it("shows both when both are filled", () => {
    render(<ProductInfoLines statusLine="A" estimatedDeliveryLine="B" />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
