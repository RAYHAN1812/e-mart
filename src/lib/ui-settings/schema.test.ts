import { describe, expect, it } from "vitest";
import {
  buttonColors,
  defaultGridLook,
  defaultUiSettings,
  fillTemplate,
  gridLookSchema,
  mergeUiSettings,
} from "./schema";

describe("ui settings", () => {
  it("falls back to defaults for missing or invalid data", () => {
    expect(mergeUiSettings(null)).toEqual(defaultUiSettings);
    expect(mergeUiSettings({ buttons: { order: { bg: "red", fg: "#000000" } } })).toEqual(defaultUiSettings);
  });
  it("keeps valid stored values, and a blank text stays blank", () => {
    const m = mergeUiSettings({
      buttons: { call: { bg: "#112233", fg: "#FFFFFF" } },
      texts: { deliveryTime: "", thanksHeading: "Thanks!", statusLine: "" },
    });
    expect(m.buttons.call).toEqual({ bg: "#112233", fg: "#FFFFFF" });
    expect(m.texts.thanksHeading).toBe("Thanks!");
    // Blank means hidden: it never turns back into the standard wording. A text never saved keeps it.
    expect(m.texts.deliveryTime).toBe("");
    expect(m.texts.statusLine).toBe("");
    expect(m.texts.confirmMessage).toBe(defaultUiSettings.texts.confirmMessage);
  });
  it("fills placeholders and leaves unknown ones", () => {
    expect(fillTemplate("Order {number}: {min}-{max} {x}", { number: "SM-1", min: 3, max: 5 })).toBe(
      "Order SM-1: 3-5 {x}",
    );
  });
  it("only styles buttons whose colours were set", () => {
    expect(buttonColors(null)).toBeUndefined();
    expect(buttonColors({ bg: "#111111", fg: "#ffffff" })).toMatchObject({
      backgroundColor: "#111111",
      color: "#ffffff",
    });
  });
  it("keeps the built-in card look until a grid look is saved", () => {
    expect(mergeUiSettings(null).grid).toBeNull();
    expect(mergeUiSettings({ grid: { cols: { desktop: 99 } } }).grid).toBeNull();
  });
  it("accepts a valid saved grid look and rejects out-of-range values", () => {
    expect(gridLookSchema.safeParse(defaultGridLook).success).toBe(true);
    expect(mergeUiSettings({ grid: defaultGridLook }).grid).toEqual(defaultGridLook);
    const bad = (over: object) => gridLookSchema.safeParse({ ...defaultGridLook, ...over }).success;
    expect(bad({ cols: { desktop: 7, tablet: 3, mobile: 2 } })).toBe(false);
    expect(bad({ cols: { desktop: 1, tablet: 3, mobile: 2 } })).toBe(false);
    expect(bad({ cols: { desktop: 6, tablet: 3, mobile: 3 } })).toBe(false);
    expect(bad({ card: { ...defaultGridLook.card, bg: "red" } })).toBe(false);
  });
  it("keeps a look saved before phone price sizes existed", () => {
    const old = JSON.parse(JSON.stringify(defaultGridLook));
    for (const k of ["regular", "sale", "original"]) delete old.price[k].sizeMobile;
    expect(mergeUiSettings({ grid: old }).grid).toEqual(old);
  });
  it("a saved grid look survives merging other settings", () => {
    const grid = { ...defaultGridLook, cols: { desktop: 6, tablet: 3, mobile: 1 } };
    expect(mergeUiSettings({ ...defaultUiSettings, grid }).grid?.cols).toEqual({ desktop: 6, tablet: 3, mobile: 1 });
  });

  it("renews the first standard thank-you texts and leaves staff's own alone", () => {
    const old = { thanksHeading: "ধন্যবাদ, আপনার অর্ডার গ্রহণ করা হয়েছে!", confirmMessage: "Our own words" };
    const m = mergeUiSettings({ texts: old });
    expect(m.texts.thanksHeading).toBe(defaultUiSettings.texts.thanksHeading);
    expect(m.texts.confirmMessage).toBe("Our own words");
  });
});
