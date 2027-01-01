// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tags = () =>
  [...document.querySelectorAll("script")].filter((s) =>
    /googletagmanager|fbevents|trackbridge/.test(s.src + s.innerHTML),
  );

describe("TrackingScripts, with no cookie message", () => {
  beforeEach(() => {
    vi.resetModules();
    tags().forEach((s) => s.remove());
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(cleanup);

  const shown = async () => {
    const { TrackingScripts, CookieSettingsButton } = await import("./tracking-scripts");
    const { track } = await import("@/lib/tracking/data-layer");
    const w = window as unknown as { dataLayer?: Record<string, unknown>[]; __smConsent?: string };
    delete w.dataLayer;
    delete w.__smConsent;
    render(
      <>
        <TrackingScripts gtmId="GTM-TEST123" />
        <CookieSettingsButton gtmId="GTM-TEST123" />
      </>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    track("purchase", [{ item_id: "1", item_name: "Tray", price: 10, quantity: 1 }], {
      transaction_id: "10001",
      customer,
    });
    return w;
  };
  const customer = { first_name: "A", last_name: "B", phone: "+8801700000000", country: "bd", address: "C" };
  const saved = () => ["sm_consent", "sm_consent_customer"].map((k) => localStorage.getItem(k));

  it("grants consent on the first visit, and clears the customer right after the purchase", async () => {
    const w = await shown();
    expect(saved()).toEqual(["granted", "granted"]);
    expect(w.__smConsent).toBe("granted");
    expect(w.dataLayer!.find((e) => e.event === "purchase")!.user_data).toEqual(customer);
    expect(w.dataLayer!.at(-1)).toEqual({ user_data: null });
    await waitFor(() => expect(tags().length).toBeGreaterThan(0));
  });

  it("loads no tag after an earlier no", async () => {
    localStorage.setItem("sm_consent", "denied");
    const w = await shown();
    expect(w.__smConsent).toBe("denied");
    expect(tags()).toHaveLength(0);
  });

  it("saves a no from Cookie settings", async () => {
    await shown();
    fireEvent.click(screen.getByText("Cookie settings"));
    expect(saved()).toEqual(["denied", "denied"]);
  });

  it("leaves out visitors who send Do Not Track", async () => {
    Object.defineProperty(navigator, "doNotTrack", { value: "1", configurable: true });
    try {
      const w = await shown();
      expect(w.__smConsent).toBe("denied");
      expect(saved()).toEqual([null, null]);
    } finally {
      Object.defineProperty(navigator, "doNotTrack", { value: null, configurable: true });
    }
  });

  it("loads TrackBridge only with consent", async () => {
    vi.stubEnv("NEXT_PUBLIC_TRACKBRIDGE_SITE_ID", "test-1");
    const ours = () => tags().filter((s) => s.src === "https://trackbridge-api.vercel.app/s/test-1.js");
    try {
      localStorage.setItem("sm_consent", "denied");
      await shown();
      expect(ours()).toHaveLength(0);
      cleanup();
      localStorage.clear();
      await shown();
      await waitFor(() => expect(ours()).toHaveLength(1));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("renders nothing when no ids are configured", async () => {
    const { TrackingScripts } = await import("./tracking-scripts");
    const { container } = render(<TrackingScripts />);
    expect(container.innerHTML).toBe("");
  });
});
