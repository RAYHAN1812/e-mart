import { afterEach, describe, expect, it, vi } from "vitest";
import { checkContainer } from "./check-container";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllGlobals());

const google = (answer: () => Promise<Response>) => {
  const fetchMock = vi.fn((_url: string) => answer());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("checkContainer", () => {
  it("asks Google for the script visitors load, and nothing else", async () => {
    const fetchMock = google(async () => new Response("// script"));
    expect(await checkContainer("GTM-ABC123")).toBe("published");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"]);
  });

  it("tells an unknown or unpublished container from Google not answering", async () => {
    google(async () => new Response("", { status: 404 }));
    expect(await checkContainer("GTM-ABC123")).toBe("missing");
    google(async () => new Response("", { status: 503 }));
    expect(await checkContainer("GTM-ABC123")).toBe("no-answer");
    google(() => Promise.reject(new Error("offline")));
    expect(await checkContainer("GTM-ABC123")).toBe("no-answer");
  });

  it("never sends a request for something that isn't a container id", async () => {
    const fetchMock = google(async () => new Response(""));
    expect(await checkContainer("GTM-1/../../x?y=")).toBe("missing");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
