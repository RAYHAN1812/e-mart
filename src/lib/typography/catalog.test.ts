import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/supabase/public", () => ({ createSupabasePublicClient: () => null }));

import { parseTypography } from "./catalog";
import { typographyFontIds, typographyStyle } from "./get";

describe("typography", () => {
  it("accepts only fonts from the built-in list", () => {
    expect(parseTypography({ bengali: "anek-bangla", english: "inter" })).toEqual({
      bengali: "anek-bangla",
      english: "inter",
    });
    expect(parseTypography({ bengali: "https://evil.example/x.css", english: "Comic Sans" })).toEqual({
      bengali: null,
      english: null,
    });
    expect(parseTypography("default")).toEqual({ bengali: null, english: null });
  });

  it("changes nothing when no font is chosen", () => {
    expect(typographyStyle({ bengali: null, english: null })).toEqual({});
    expect(typographyFontIds({ bengali: null, english: null })).toEqual([]);
  });

  it("puts English first and keeps a Bengali face when only English is picked", () => {
    expect(typographyFontIds({ bengali: null, english: "poppins" })).toEqual(["poppins", "hind-siliguri"]);
    const st = typographyStyle({ bengali: "baloo-da-2", english: "roboto" });
    expect(st["--font-body"]).toBe("var(--f-roboto), var(--f-baloo-da-2), system-ui, sans-serif");
    expect(st["--font-display-face"]).toBe(st["--font-body"]);
  });
});
