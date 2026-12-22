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
  it("keeps valid stored values and defaults blank texts", () => {
    const m = mergeUiSettings({
      buttons: { call: { bg: "#112233", fg: "#FFFFFF" } },
      texts: { deliveryTime: "", thanksHeading: "Thanks!", confirmMessage: "", statusLine: "" },
    });
    expect(m.buttons.call).toEqual({ bg: "#112233", fg: "#FFFFFF" });
    expect(m.texts.thanksHeading).toBe("Thanks!");
    // Blank delivery time, status and estimated delivery lines stay blank (the line is hidden); other blanks use the default wording.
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
  it("keeps blank status and estimated delivery lines blank instead of restoring defaults", () => {
    const m = mergeUiSettings({ texts: { statusLine: "", estimatedDelivery: "", thanksHeading: "" } });
    expect(m.texts.statusLine).toBe("");
    expect(m.texts.estimatedDelivery).toBe("");
    expect(m.texts.thanksHeading).not.toBe("");
    expect(mergeUiSettings({}).texts.statusLine).not.toBe("");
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
  it("a saved grid look survives merging other settings", () => {
    const grid = { ...defaultGridLook, cols: { desktop: 6, tablet: 3, mobile: 1 } };
    expect(mergeUiSettings({ ...defaultUiSettings, grid }).grid?.cols).toEqual({ desktop: 6, tablet: 3, mobile: 1 });
  });
});
