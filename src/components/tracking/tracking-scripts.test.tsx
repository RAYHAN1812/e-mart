// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tags = () =>
  [...document.querySelectorAll("script")].filter((s) => /googletagmanager|fbevents/.test(s.src + s.innerHTML));

describe("TrackingScripts consent", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("@/config/cookie-message", () => ({ SHOW_COOKIE_MESSAGE: true }));
    vi.stubEnv("NEXT_PUBLIC_GTM_ID", "GTM-TEST123");
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("asks first and loads no tag before consent", async () => {
    const { TrackingScripts } = await import("./tracking-scripts");
    render(<TrackingScripts gtmId="GTM-TEST123" />);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(tags()).toHaveLength(0);
  });

  it("remembers a rejection and never loads tags", async () => {
    const { TrackingScripts } = await import("./tracking-scripts");
    render(<TrackingScripts gtmId="GTM-TEST123" />);
    fireEvent.click(screen.getByText("Decline"));
    expect(localStorage.getItem("sm_consent")).toBe("denied");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(tags()).toHaveLength(0);
  });

  it("shows the question again from Cookie settings", async () => {
    localStorage.setItem("sm_consent", "denied");
    const { TrackingScripts, CookieSettingsButton } = await import("./tracking-scripts");
    render(
      <>
        <TrackingScripts gtmId="GTM-TEST123" />
        <CookieSettingsButton gtmId="GTM-TEST123" />
      </>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByText("Cookie settings"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("renders nothing when no ids are configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_GTM_ID", "");
    const { TrackingScripts } = await import("./tracking-scripts");
    const { container } = render(<TrackingScripts />);
    expect(container.innerHTML).toBe("");
  });
});

describe("with the cookie message hidden", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock("@/config/cookie-message");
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

  it("keeps an earlier no", async () => {
    localStorage.setItem("sm_consent", "denied");
    const w = await shown();
    expect(w.__smConsent).toBe("denied");
    expect(w.dataLayer!.some((e) => "user_data" in e)).toBe(false);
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
});
