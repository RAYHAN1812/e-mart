import { describe, expect, it, vi } from "vitest";
import { canMove, canPublish } from "./status";

vi.mock("server-only", () => ({}));

describe("video status rules", () => {
  it("only moves forward through review and approval", () => {
    expect(canMove("draft", "ready_for_review")).toBe(true);
    expect(canMove("ready_for_review", "approved")).toBe(true);
    expect(canMove("draft", "approved")).toBe(false);
    expect(canMove("draft", "published")).toBe(false);
    expect(canMove("published", "draft")).toBe(false);
    expect(canMove("approved", "publishing")).toBe(true);
  });
  it("publishes only approved videos that have a file and an approver", () => {
    const base = { status: "approved" as const, video_url: "https://x/v.mp4", approved_by: "u1" };
    expect(canPublish(base)).toBe(true);
    expect(canPublish({ ...base, status: "ready_for_review" })).toBe(false);
    expect(canPublish({ ...base, video_url: null })).toBe(false);
    expect(canPublish({ ...base, approved_by: null })).toBe(false);
  });
});

describe("publishPageVideo", () => {
  it("returns an id only when Facebook gives one", async () => {
    process.env.META_PAGE_ID = "123";
    process.env.META_PAGE_ACCESS_TOKEN = "tok";
    const { publishPageVideo } = await import("./facebook");
    const ok = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "999" }), { status: 200 }));
    await expect(publishPageVideo({ videoUrl: "https://x/v.mp4", description: "hi", fetchImpl: ok })).resolves.toEqual({
      id: "999",
    });
    const sent = ok.mock.calls[0][1].body as URLSearchParams;
    expect(sent.get("file_url")).toBe("https://x/v.mp4");
    expect(sent.get("published")).toBeNull();
    const bad = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: { message: "Invalid token" } }), { status: 400 }));
    await expect(publishPageVideo({ videoUrl: "https://x/v.mp4", description: "hi", fetchImpl: bad })).rejects.toThrow(
      "Invalid token",
    );
    const empty = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await expect(
      publishPageVideo({ videoUrl: "https://x/v.mp4", description: "hi", fetchImpl: empty }),
    ).rejects.toThrow();
  });
  it("creates an unpublished scheduled post and refuses bad times and non-https files", async () => {
    const { publishPageVideo } = await import("./facebook");
    const ok = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "5" }), { status: 200 }));
    await publishPageVideo({
      videoUrl: "https://x/v.mp4",
      description: "",
      scheduleAt: new Date(Date.now() + 3600_000),
      fetchImpl: ok,
    });
    const sent = ok.mock.calls[0][1].body as URLSearchParams;
    expect(sent.get("published")).toBe("false");
    expect(sent.get("scheduled_publish_time")).toBeTruthy();
    await expect(
      publishPageVideo({
        videoUrl: "https://x/v.mp4",
        description: "",
        scheduleAt: new Date(Date.now() + 60_000),
        fetchImpl: ok,
      }),
    ).rejects.toThrow("10 minutes");
    await expect(publishPageVideo({ videoUrl: "http://x/v.mp4", description: "", fetchImpl: ok })).rejects.toThrow(
      "https",
    );
  });
});
