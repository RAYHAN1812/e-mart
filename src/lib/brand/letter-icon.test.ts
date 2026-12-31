import { expect, it } from "vitest";
import { defaultBrand } from "@/config/brand";
import { letterIcon } from "./letter-icon";

const svg = (name: string) =>
  decodeURIComponent(letterIcon({ name, colors: defaultBrand.colors }).split(",").slice(1).join(","));

it("shows the first letter of the store name in the store's colour", () => {
  expect(svg("kitchen Corner")).toContain(">K</text>");
  expect(svg("Kitchen")).toContain(`fill="${defaultBrand.colors.primary}"`);
});

it("never lets a name break out of the picture", () => {
  expect(svg("<script>")).toContain("></text>");
});
