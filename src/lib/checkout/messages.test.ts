import { describe, expect, it } from "vitest";
import { isBdPhone } from "./messages";
import { bdPhone } from "./schema";

describe("isBdPhone", () => {
  it("matches the server schema", () => {
    for (const v of ["01712345678", "+8801712345678", "880 1712-345678", "01212345678", "0171234567", "abc", ""]) {
      expect(isBdPhone(v)).toBe(bdPhone.safeParse(v).success);
    }
  });
});
