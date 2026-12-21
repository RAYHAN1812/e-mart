// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExternalRisk } from "@/lib/admin/risk-check";

const actions = vi.hoisted(() => ({
  checkRisk: vi.fn(async () => ({ error: "x" })),
  checkFraudRisk: vi.fn(async () => ({ state: "error", source: "x", error: "FraudChecker down" })),
  checkExternalSteadfast: vi.fn(),
}));
vi.mock("./risk-actions", () => actions);
import { RiskCheck, SteadfastCard } from "./risk-check";

afterEach(cleanup);

const data = {
  phone: "01712345678",
  deliveryRatio: 80,
  cancellationRatio: 15,
  returnRatio: 5,
  volumeBand: null,
  volumeRange: "10-20",
  deliveredCount: 8,
  cancelledCount: 2,
  totalReports: 3,
  doubtfulReports: false,
  fraudCategories: [],
};
const ok = (over = {}): ExternalRisk => ({
  ok: true,
  source: "x",
  checkedAt: "2026-12-21T05:00:00Z",
  data: { ...data, ...over },
});

describe("SteadfastCard", () => {
  it("shows the returned percentages, parcel range, reports and source, with no button", () => {
    render(<SteadfastCard ext={ok()} />);
    expect(screen.getAllByText("80%").length).toBeGreaterThan(0);
    expect(screen.getByText("15%")).toBeTruthy();
    expect(screen.getByText("5%")).toBeTruthy();
    expect(screen.getByText("10-20")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText(/Source: Steadfast merchant API/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("does not invent missing fields", () => {
    render(<SteadfastCard ext={ok({ returnRatio: null, volumeRange: null, totalReports: null })} />);
    expect(screen.getAllByText("Not provided").length).toBe(2);
    expect(screen.getByText("–")).toBeTruthy();
  });
  it("shows loading, error and empty states", () => {
    const { rerender } = render(<SteadfastCard ext={null} />);
    expect(screen.getByRole("status")).toBeTruthy();
    rerender(<SteadfastCard ext={{ ok: false, source: "x", error: "Limit used up" }} />);
    expect(screen.getByRole("alert").textContent).toContain("Limit used up");
    rerender(
      <SteadfastCard
        ext={ok({
          deliveryRatio: null,
          cancellationRatio: null,
          returnRatio: null,
          deliveredCount: null,
          cancelledCount: null,
          totalReports: null,
        })}
      />,
    );
    expect(screen.getByText(/no delivery history for this number yet/)).toBeTruthy();
  });
});

describe("RiskCheck", () => {
  it("loads Steadfast history on its own, once, with no Steadfast buttons", async () => {
    actions.checkExternalSteadfast.mockResolvedValue(ok());
    render(<RiskCheck phone="01712345678" />);
    await waitFor(() => expect(actions.checkExternalSteadfast).toHaveBeenCalledTimes(1));
    expect(actions.checkExternalSteadfast).toHaveBeenCalledWith("01712345678");
    expect((await screen.findAllByText("80%")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Steadfast/ })).toBeNull();
  });
  it("shows the saved-answer message from the server when the limit is reached", async () => {
    actions.checkExternalSteadfast.mockResolvedValue({ ok: false, source: "x", error: "Steadfast lookups are paused" });
    render(<RiskCheck phone="01712345679" />);
    expect((await screen.findByText(/lookups are paused/)).textContent).toBeTruthy();
  });
  it("no longer lists Pathao or RedX customer history", () => {
    actions.checkExternalSteadfast.mockResolvedValue(ok());
    render(<RiskCheck phone="01712345670" />);
    expect(screen.queryByText(/RedX/)).toBeNull();
    expect(screen.queryByText(/Not available/)).toBeNull();
  });
});
