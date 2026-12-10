import { describe, expect, it } from "vitest";
import { safeLocalPath } from "./safe-redirect";

describe("safeLocalPath", () => {
  it("keeps paths on this site", () => {
    expect(safeLocalPath("/account/orders?x=1", "/account")).toBe("/account/orders?x=1");
  });
  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "/\tevil", "", null])("blocks %s", (bad) => {
    expect(safeLocalPath(bad, "/account")).toBe("/account");
  });
});
