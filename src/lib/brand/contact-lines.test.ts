import { describe, expect, it } from "vitest";
import { defaultBrand } from "@/config/brand";
import { contactLines } from "./contact-lines";

const lines = (contact: Partial<typeof defaultBrand.contact>) =>
  contactLines({ contact: { ...defaultBrand.contact, ...contact } });

describe("contactLines", () => {
  it("opens the phone, WhatsApp and mail apps, with the country code WhatsApp needs", () => {
    const got = lines({ phone: "+880 1346-792773", whatsapp: "01346792773", email: "help@example.com" });
    const href = (kind: string) => got.find((l) => l.kind === kind)?.href;
    expect(href("phone")).toBe("tel:+8801346792773");
    expect(href("whatsapp")).toBe("https://wa.me/8801346792773");
    expect(href("email")).toBe("mailto:help@example.com");
  });

  it("leaves out what the shop has not filled in", () => {
    expect(lines({ phone: "", whatsapp: "", email: "", address: "", hours: "" })).toEqual([]);
  });
});
