// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultUiSettings } from "@/lib/ui-settings/defaults";
import { whatsappLink } from "@/lib/whatsapp";
import { ContactButtons, ContactFloat } from "./contact-buttons";

afterEach(cleanup);

describe("contact buttons", () => {
  it("builds a wa.me link with the country code", () => {
    expect(whatsappLink("01610-607010", "Hi")).toBe("https://wa.me/8801610607010?text=Hi");
    expect(whatsappLink("+8801610607010", "Hi")).toContain("wa.me/8801610607010");
    expect(whatsappLink("", "Hi")).toBeNull();
  });

  it("shows WhatsApp and Messenger and no call link", () => {
    const { container } = render(
      <ContactButtons whatsapp="01610607010" messenger="https://m.me/shop" productName="Mug" />,
    );
    expect(screen.getByText(/WhatsApp Message: 01610607010/)).toBeTruthy();
    expect(screen.getByText("মেসেজ করতে ক্লিক করুন")).toBeTruthy();
    expect(container.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it("supports custom labels and hiding individual buttons", () => {
    render(
      <ContactButtons
        whatsapp="01610607010"
        messenger="https://m.me/shop"
        productName="Mug"
        whatsappStyle={{ text: "হোয়াটসঅ্যাপ করুন" }}
        messengerStyle={{ hidden: true }}
      />,
    );
    expect(screen.getByText("হোয়াটসঅ্যাপ করুন: 01610607010")).toBeTruthy();
    expect(screen.queryByText("মেসেজ করতে ক্লিক করুন")).toBeNull();
  });

  it("a text left blank in Settings removes that button, unless the product has its own text", () => {
    const buttons = { ...defaultUiSettings.buttons, whatsappLabel: "", messengerLabel: "", callLabel: "" };
    const all = { whatsapp: "01610607010", messenger: "https://m.me/shop", phone: "01610607010", productName: "Mug" };
    expect(render(<ContactButtons {...all} buttons={buttons} />).container.querySelector("a")).toBeNull();
    cleanup();
    expect(render(<ContactFloat {...all} buttons={buttons} />).container.querySelector("a")).toBeNull();
    cleanup();
    render(<ContactButtons {...all} buttons={buttons} whatsappStyle={{ text: "Ask" }} />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("renders nothing without a number or link, and the float is icon-only", () => {
    expect(render(<ContactButtons whatsapp="" messenger={null} productName="Mug" />).container.innerHTML).toBe("");
    cleanup();
    render(<ContactFloat whatsapp="01610607010" messenger="https://m.me/shop" productName="Mug" />);
    expect(screen.getByLabelText("Chat on WhatsApp").textContent).toBe("");
    expect(screen.getByLabelText("Chat on Messenger").textContent).toBe("");
  });
});
