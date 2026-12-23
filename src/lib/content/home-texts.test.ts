import { describe, expect, it } from "vitest";
import { ownText, withText } from "./home-texts";

describe("texts of a homepage section", () => {
  it("keeps the standard wording until staff edit it, then blank means hidden", () => {
    expect(ownText({}, "subtitle")).toBeUndefined();
    // Saved blank before blanks could hide a text: still the standard wording.
    expect(ownText({ subtitle: "" }, "subtitle")).toBeUndefined();
    expect(ownText({ subtitle: "", blank_hides: true }, "subtitle")).toBe("");
    expect(ownText({ subtitle: " Mine " }, "subtitle")).toBe("Mine");
  });
  it("editing one text does not hide another one that was blank before", () => {
    const keys = ["subtitle", "button"];
    const edited = withText({ subtitle: "", button: "Go", limit: 4 }, keys, "button", "");
    expect(edited).toEqual({ button: "", limit: 4, blank_hides: true });
    expect(ownText(edited, "subtitle")).toBeUndefined();
    expect(ownText(edited, "button")).toBe("");
    expect(ownText(withText(edited, keys, "button", undefined), "button")).toBeUndefined();
  });
});
