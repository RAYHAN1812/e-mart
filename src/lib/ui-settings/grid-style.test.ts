import { describe, expect, it } from "vitest";
import { defaultGridLook } from "./defaults";
import { cardLook, gridListProps } from "./grid-style";

describe("grid style", () => {
  it("puts the saved columns, gaps and sizes in CSS variables", () => {
    const look = { ...defaultGridLook, cols: { desktop: 6, tablet: 2, mobile: 1 as const } };
    const { className, style } = gridListProps(look);
    expect(className).toBe("pgl");
    expect(style).toMatchObject({ "--g-cd": 6, "--g-ct": 2, "--g-cm": 1, "--g-gx": "12px", "--g-gm": "8px" });
    expect(gridListProps(look, "mobile").className).toBe("pgl pgl-mobile");
  });
  it("uses the sale price style only for discounted products", () => {
    const look = {
      ...defaultGridLook,
      price: {
        ...defaultGridLook.price,
        regular: { size: 20, weight: 700 as const, color: "#111111" },
        sale: { size: 24, weight: 800 as const, color: "#cc0000" },
      },
    };
    expect(cardLook(look, false).price).toMatchObject({ fontSize: "var(--pr)", color: "#111111" });
    expect(cardLook(look, true).price).toMatchObject({ fontSize: "var(--ps)", fontWeight: 800, color: "#cc0000" });
    // Neither price has its own phone size here, as in looks saved before that setting existed: phones use the same size.
    expect(gridListProps(look).style).toMatchObject({ "--pr-m": "20px", "--pr-d": "20px", "--ps-m": "24px" });
    expect(cardLook(look, true).original).toMatchObject({ textDecoration: "line-through" });
  });
  it("sizes prices separately for phones", () => {
    const price = { ...defaultGridLook.price, sale: { ...defaultGridLook.price.sale, size: 22, sizeMobile: 15 } };
    expect(gridListProps({ ...defaultGridLook, price }).style).toMatchObject({ "--ps-m": "15px", "--ps-d": "22px" });
  });
  it("leaves colours alone when they are not set", () => {
    const c = cardLook(defaultGridLook, false);
    expect(c.card).not.toHaveProperty("backgroundColor");
    expect(c.button).not.toHaveProperty("backgroundColor");
    expect(
      cardLook({ ...defaultGridLook, button: { ...defaultGridLook.button, bg: "#112233" } }, false).button,
    ).toMatchObject({
      backgroundColor: "#112233",
    });
  });
});
