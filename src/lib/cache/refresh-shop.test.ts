import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { updateTag, jobs } = vi.hoisted(() => ({ updateTag: vi.fn(), jobs: [] as (() => Promise<void>)[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag }));
vi.mock("next/server", () => ({ after: (f: () => Promise<void>) => jobs.push(f) }));
vi.mock("@/lib/env", () => ({ publicEnv: { NEXT_PUBLIC_SITE_URL: "https://shop.test/" } }));
vi.mock("@/lib/supabase/public", () => ({ createSupabasePublicClient: () => null }));

import { openPages, refreshShop, warmLandingPage } from "./refresh-shop";

const fetchMock = vi.fn(async (url: string) => new Response(url));
const opened = () => fetchMock.mock.calls.map((c) => c[0]);
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("VERCEL_ENV", "production");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  jobs.length = 0;
});
const run = async () => {
  const all = Promise.all(jobs.map((j) => j()));
  await vi.runAllTimersAsync();
  await all;
};

it("clears each tag at once and opens the shop's pages one time for several saves", async () => {
  refreshShop("catalog");
  refreshShop("content");
  expect(updateTag.mock.calls).toEqual([["catalog"], ["content"]]);
  expect(fetchMock).not.toHaveBeenCalled();
  await run();
  expect(opened().sort()).toEqual(
    ["/", "/cart", "/categories", "/checkout", "/products"].map((p) => `https://shop.test${p}`),
  );
});

it("opens a landing page after it was published", async () => {
  warmLandingPage("eid");
  await run();
  expect(opened()).toEqual(["https://shop.test/lp/eid"]);
});

it("opens nothing outside the live shop", () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  refreshShop("catalog");
  expect(updateTag).toHaveBeenCalledWith("catalog");
  expect(jobs).toHaveLength(0);
});

it("goes on when a page can't be opened, and stops at 120", async () => {
  fetchMock.mockRejectedValueOnce(new Error("offline"));
  await openPages(Array.from({ length: 150 }, (_, i) => `/p${i}`));
  expect(fetchMock).toHaveBeenCalledTimes(120);
});
