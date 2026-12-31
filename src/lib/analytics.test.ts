import { describe, expect, it } from "vitest";
import { classifyPath, deviceOf, isBot, sourceOf } from "./analytics";

describe("analytics helpers", () => {
  it("classifies pages and drops queries and order numbers", () => {
    expect(classifyPath("/")).toEqual({ kind: "home", path: "/" });
    expect(classifyPath("/product/shirt?utm_source=x")).toEqual({ kind: "product", path: "/product/shirt" });
    expect(classifyPath("/order/SM-261217-00001")).toEqual({ kind: "order_complete", path: "/order/*" });
    expect(classifyPath("/order-success/10021")).toEqual({ kind: "order_complete", path: "/order-success/*" });
    expect(classifyPath("/checkout")?.kind).toBe("checkout");
    expect(classifyPath("/search?q=phone")).toEqual({ kind: "search", path: "/search" });
  });
  it("ignores admin and api paths", () => {
    expect(classifyPath("/admin/orders")).toBeNull();
    expect(classifyPath("/api/track")).toBeNull();
    expect(classifyPath("not-a-path")).toBeNull();
  });
  it("detects devices and bots", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 17_0)")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot("Mozilla/5.0 (Linux; Android 14) Mobile")).toBe(false);
  });
  it("names the traffic source", () => {
    expect(sourceOf("Facebook", "", "sadidmartbd.com")).toBe("facebook");
    expect(sourceOf("", "https://www.google.com/search", "sadidmartbd.com")).toBe("google.com");
    expect(sourceOf("", "https://sadidmartbd.com/x", "sadidmartbd.com")).toBe("direct");
    expect(sourceOf("", "", "sadidmartbd.com")).toBe("direct");
  });
});
