import { describe, expect, it } from "vitest";
import { buttonColors, defaultUiSettings, fillTemplate, mergeUiSettings } from "./schema";

describe("ui settings", () => {
  it("falls back to defaults for missing or invalid data", () => {
    expect(mergeUiSettings(null)).toEqual(defaultUiSettings);
    expect(mergeUiSettings({ buttons: { order: { bg: "red", fg: "#000000" } } })).toEqual(defaultUiSettings);
  });
  it("keeps valid stored values and defaults blank texts", () => {
    const m = mergeUiSettings({
      buttons: { call: { bg: "#112233", fg: "#FFFFFF" } },
      texts: { deliveryTime: "", thanksHeading: "Thanks!", statusLine: "" },
    });
    expect(m.buttons.call).toEqual({ bg: "#112233", fg: "#FFFFFF" });
    expect(m.texts.thanksHeading).toBe("Thanks!");
    // A blank delivery time stays blank (the line is hidden); other blanks use the default wording.
    expect(m.texts.deliveryTime).toBe("");
    expect(m.texts.statusLine).toBe(defaultUiSettings.texts.statusLine);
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
});
