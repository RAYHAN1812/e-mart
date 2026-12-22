import { describe, expect, it } from "vitest";
import { buildVideoEmbedUrl, extractYouTubeId, normalizeLandingConfig, readableTextColor, whatsappUrl } from "./config";

describe("landing config helpers", () => {
  it("normalizes legacy landing page records cleanly", () => {
    const cfg = normalizeLandingConfig(undefined, {
      benefits: ["100% Cotton", "Fast Delivery"],
      offer_ends_at: "2026-12-31T18:00:00Z",
      show_reviews: false,
    });
    expect(cfg.countdown.enabled).toBe(true);
    expect(cfg.features.items).toHaveLength(2);
    expect(cfg.features.items[0]?.title).toBe("100% Cotton");
    expect(cfg.sections.show_reviews).toBe(false);
    expect(cfg.pricing.mode).toBe("regular");
  });

  it("builds safe WhatsApp links for Bangladesh numbers", () => {
    expect(whatsappUrl("01712-345678", "Order now")).toBe("https://wa.me/8801712345678?text=Order%20now");
    expect(whatsappUrl("8801812345678")).toBe("https://wa.me/8801812345678");
    expect(whatsappUrl("123")).toBeNull();
  });

  it("extracts YouTube IDs and builds muted autoplay loop embed URLs", () => {
    expect(extractYouTubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeId("https://www.youtube.com/shorts/abc123XYZ")).toBe("abc123XYZ");
    const url = buildVideoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ", {
      autoplayMuted: true,
      loop: true,
    });
    expect(url).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(url).toContain("autoplay=1");
    expect(url).toContain("mute=1");
    expect(url).toContain("loop=1");
    expect(url).toContain("playlist=dQw4w9WgXcQ");
  });

  it("rejects non-YouTube/non-Facebook video URLs", () => {
    expect(buildVideoEmbedUrl("https://evil.example/video")).toBeNull();
  });

  it("picks readable text contrast colors", () => {
    expect(readableTextColor("#FF7900")).toBe("#1A1A1A");
    expect(readableTextColor("#006B43")).toBe("#FFFFFF");
    expect(readableTextColor("#0F172A")).toBe("#FFFFFF");
    expect(readableTextColor("#FFFFFF")).toBe("#1A1A1A");
  });
});

describe("landing reviews", () => {
  it("defaults to no reviews and never publishes one on its own", () => {
    expect(normalizeLandingConfig({}).reviews.items).toEqual([]);
    const cfg = normalizeLandingConfig({ reviews: { items: [{ id: "r1", name: "Rina", text: "Good", rating: 4 }] } });
    expect(cfg.reviews.items[0]).toMatchObject({ published: false, rating: 4, image_path: "" });
  });
  it("rejects a rating outside 1 to 5 by falling back to the default config", () => {
    const cfg = normalizeLandingConfig({ reviews: { items: [{ id: "r1", name: "A", text: "B", rating: 9 }] } });
    expect(cfg.reviews.items).toEqual([]);
  });
});
