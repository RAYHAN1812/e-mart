import { describe, expect, it } from "vitest";
import { normalizeLandingConfig } from "@/lib/landing/config";
import { paisaToTaka, takaToPaisa } from "./landing-offers";

describe("taka and paisa conversion", () => {
  it("converts without floating point", () => {
    expect(takaToPaisa("300")).toBe(30000);
    expect(takaToPaisa("123.45")).toBe(12345);
    expect(takaToPaisa("0.1")).toBe(10);
    expect(takaToPaisa("1.005")).toBeNull();
    expect(takaToPaisa("-5")).toBeNull();
    expect(takaToPaisa("abc")).toBeNull();
    expect(paisaToTaka(30000)).toBe("300");
    expect(paisaToTaka(12305)).toBe("123.05");
    expect(paisaToTaka(null)).toBe("");
  });
});

describe("landing offers config", () => {
  const id = "2833ae75-5129-54b5-bf56-0f64c03d03eb";
  it("keeps valid offers and drops bad ones without resetting the page", () => {
    const cfg = normalizeLandingConfig({
      theme: { bg_color: "#112233" },
      offers: {
        items: [
          { variant_id: id, price: 30000 },
          { variant_id: "nope", price: 5 },
          { variant_id: id, price: 0 },
        ],
      },
    });
    expect(cfg.theme.bg_color).toBe("#112233");
    expect(cfg.offers.items).toEqual([
      { variant_id: id, price: 30000, original_price: null, enabled: true, confirmed: false },
    ]);
  });
});
