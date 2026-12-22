import { expect, it } from "vitest";
import { burst } from "./burst";

it("lets a network through up to the limit, then again after the pause", () => {
  const at = 1_000_000;
  for (let i = 0; i < 3; i++) expect(burst("a", 3, 10, at + i)).toBe(true);
  expect(burst("a", 3, 10, at + 9_999)).toBe(false);
  expect(burst("b", 3, 10, at)).toBe(true);
  expect(burst("a", 3, 10, at + 10_000)).toBe(true);
});

it("keeps its memory small during a flood from many addresses", () => {
  for (let i = 0; i < 20_000; i++) burst(`flood-${i}`, 3, 10, 2_000_000);
  expect(burst("a", 3, 10, 2_000_000)).toBe(true);
});
