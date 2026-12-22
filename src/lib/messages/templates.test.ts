import { describe, expect, it } from "vitest";
import { orderStatuses } from "@/lib/order-status";
import {
  fillMessage,
  messageFor,
  messageKinds,
  parseMessages,
  smsLink,
  smsParts,
  standardText,
  textProblem,
  type MessageValues,
} from "./templates";

const values: MessageValues = {
  name: "রহিমা",
  number: "#10001",
  total: "৳1,250",
  due: "৳1,250",
  courier: "Steadfast",
  tracking_code: "T-1",
  tracking_url: "https://shop.test/track-order?order=10001",
  brand: "Sadid Mart",
  phone: "01700000000",
};

describe("messages to customers", () => {
  it("has a message for every status where the customer has something new to hear", () => {
    expect(orderStatuses.filter((s) => !messageFor[s])).toEqual(["returned", "refunded"]);
    expect(new Set(orderStatuses.map((s) => messageFor[s]).filter(Boolean))).toEqual(new Set(messageKinds));
  });

  it("fills in the standard texts completely", () => {
    for (const kind of messageKinds) {
      expect(textProblem(standardText[kind])).toBeNull();
      const text = fillMessage(standardText[kind], values);
      expect(text).toContain("#10001");
      expect(text).not.toMatch(/[{}]/);
    }
  });

  it("leaves out a line that needs a detail the order doesn't have", () => {
    const text = fillMessage(standardText.dispatched, { ...values, courier: "", tracking_code: "", due: "" });
    expect(text).toBe(
      "প্রিয় রহিমা,\nআপনার অর্ডার #10001 কুরিয়ারে পাঠানো হয়েছে।\nঅর্ডারের অবস্থা দেখুন: https://shop.test/track-order?order=10001",
    );
    expect(fillMessage("Code: {{tracking_code}}", { ...values, tracking_code: "" })).toBe("");
  });

  it("puts names in as they are, whatever they contain", () => {
    expect(fillMessage("Dear {{ name }},", { ...values, name: "$& {{total}}" })).toBe("Dear $& {{total}},");
  });

  it("refuses details it can't fill in", () => {
    expect(textProblem("Order {{number}} is ready")).toBeNull();
    expect(textProblem("Order {{numbr}} is ready")).toContain("{{numbr}}");
    expect(textProblem("Order {{constructor}} is ready")).toContain("{{constructor}}");
    expect(textProblem("Order {number} is ready")).toContain("left over");
    expect(textProblem("Order {{number is ready")).toContain("left over");
    expect(textProblem("  short ")).toContain("at least");
    expect(textProblem("a".repeat(601))).toContain("600");
  });

  it("counts SMS the way networks do", () => {
    expect(smsParts("a".repeat(160))).toBe(1);
    expect(smsParts("a".repeat(161))).toBe(2);
    expect(smsParts("অ".repeat(70))).toBe(1);
    expect(smsParts("অ".repeat(71))).toBe(2);
    expect(smsParts("অ".repeat(135))).toBe(3);
  });

  it("opens the SMS app with the country code and the whole text", () => {
    expect(smsLink("01700000000", "a & b\nঅ")).toBe("sms:+8801700000000?&body=a%20%26%20b%0A%E0%A6%85");
  });

  it("uses the standard text wherever nothing usable is saved", () => {
    for (const stored of [null, "x", [], { received: 5 }, { received: { text: "{{nope}} nope nope" } }])
      expect(parseMessages(stored).received).toEqual({ on: true, text: standardText.received });
    const own = parseMessages({ delivered: { on: false, text: "ধন্যবাদ {{name}}, আবার আসবেন।" } });
    expect(own.delivered).toEqual({ on: false, text: "ধন্যবাদ {{name}}, আবার আসবেন।" });
    expect(own.cancelled.on).toBe(true);
  });
});
