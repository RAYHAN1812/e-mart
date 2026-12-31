// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(cleanup);

  it("asks nobody, saves no choice and loads no tag", async () => {
    const { TrackingScripts, CookieSettingsButton } = await import("./tracking-scripts");
    render(
      <>
        <TrackingScripts gtmId="GTM-TEST123" />
        <CookieSettingsButton gtmId="GTM-TEST123" />
      </>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByText("Cookie settings"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("sm_consent")).toBeNull();
    expect(localStorage.getItem("sm_consent_customer")).toBeNull();
    expect(tags()).toHaveLength(0);
  });

  it("keeps customer data out of a purchase", async () => {
    const { TrackingScripts } = await import("./tracking-scripts");
    const { track } = await import("@/lib/tracking/data-layer");
    const w = window as unknown as { dataLayer?: Record<string, unknown>[]; __smConsent?: string };
    delete w.dataLayer;
    delete w.__smConsent;
    render(<TrackingScripts gtmId="GTM-TEST123" />);
    const customer = { first_name: "A", last_name: "B", phone: "+8801700000000", country: "bd", address: "C" };
    track("purchase", [{ item_id: "1", item_name: "Tray", price: 10, quantity: 1 }], {
      transaction_id: "10001",
      customer,
    });
    expect(w.__smConsent).toBe("denied");
    expect(w.dataLayer!.some((e) => e.event === "purchase")).toBe(true);
    expect(w.dataLayer!.some((e) => "user_data" in e)).toBe(false);
  });
});
