import { describe, expect, it } from "vitest";
import { homeDraftSchema, picturesIn, problemsOf, type BannerDraft, type SectionDraft } from "./home-draft";
import { isShopLink } from "./links";

const ID = "11111111-1111-4111-8111-111111111111";
const banner = (b: Partial<BannerDraft> = {}) => ({
  id: ID,
  placement: "hero" as const,
  title: "Sale",
  image_path: "banners/a.png",
  is_active: true,
  ...b,
});
const section = (s: Partial<SectionDraft>) => ({ id: ID, kind: "banner" as const, is_active: true, ...s });
const read = (banners: object[], sections: object[] = []) => homeDraftSchema.parse({ banners, sections });
const problems = (banners: object[], sections: object[] = []) =>
  problemsOf(read(banners, sections), [{ id: ID, slug: "audio" }]).map((p) => p.message);

describe("home page draft", () => {
  it("lets unfinished work be saved but not published", () => {
    expect(problems([banner({ image_path: "" })])).toEqual(["“Sale”: add a picture."]);
    expect(problems([banner({ title: " " })])).toEqual(["A banner without a headline: give it a headline."]);
    expect(problems([banner({ image_path: "", is_active: false })])).toEqual([]);
    expect(problems([banner({ placement: "promo_strip", image_path: "" })])).toEqual([]);
  });
  it("checks links, buttons, dates and categories", () => {
    expect(problems([banner({ link_url: "javascript:alert(1)" })])).toHaveLength(1);
    expect(problems([banner({ cta_label: "Buy" })])).toEqual(["“Sale”: the button needs a link."]);
    expect(
      problems([banner({ starts_at: "2027-01-02T00:00:00+06:00", ends_at: "2027-01-01T00:00:00+06:00" })]),
    ).toEqual(["“Sale”: the end must be after the start."]);
    expect(problems([banner({ category_id: "22222222-2222-4222-8222-222222222222" })])).toHaveLength(1);
    expect(
      problems([], [section({ kind: "product_list", title: "New", config: { category_slug: "gone" } })]),
    ).toHaveLength(1);
  });
  it("refuses pictures and kinds that are not of the shop", () => {
    for (const image_path of ["javascript:x", "../secret.png", "http://example.com/a.png"])
      expect(homeDraftSchema.safeParse({ banners: [banner({ image_path })], sections: [] }).success).toBe(false);
    expect(homeDraftSchema.safeParse({ banners: [], sections: [{ ...section({}), kind: "script" }] }).success).toBe(
      false,
    );
  });
  it("finds every picture once", () => {
    expect(
      picturesIn(
        read([banner({ mobile_image_path: "banners/b.png" })], [section({ config: { image_path: "banners/a.png" } })]),
      ),
    ).toEqual(["banners/a.png", "banners/b.png"]);
  });
  it("knows which links lead somewhere safe", () => {
    expect(["/offers", "https://example.com/a"].every(isShopLink)).toBe(true);
    expect(
      ["//evil.example", "/\\evil.example", "http://example.com", "data:text/html,x", "offers"].some(isShopLink),
    ).toBe(false);
  });
});
