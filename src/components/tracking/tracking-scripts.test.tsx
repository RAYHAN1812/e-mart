// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tags = () =>
  [...document.querySelectorAll("script")].filter((s) => /googletagmanager|fbevents/.test(s.src + s.innerHTML));

describe("TrackingScripts consent", () => {
  beforeEach(() => {
    vi.resetModules();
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
