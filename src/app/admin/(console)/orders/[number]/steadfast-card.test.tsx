// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExternalRisk } from "@/lib/admin/risk-check";

const actions = vi.hoisted(() => ({
  checkRisk: vi.fn(async () => ({ error: "x" })),
  checkExternalSteadfast: vi.fn(),
  refreshExternalSteadfast: vi.fn(),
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
  it("shows the returned percentages, parcel range, reports, source and a refresh button", () => {
    render(<SteadfastCard ext={ok()} pending={false} onCheck={() => {}} />);
    expect(screen.getAllByText("80%").length).toBeGreaterThan(0);
    expect(screen.getByText("15%")).toBeTruthy();
    expect(screen.getByText("5%")).toBeTruthy();
    expect(screen.getByText("10-20")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText(/Source: Steadfast merchant API/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh from Steadfast" })).toBeTruthy();
  });
  it("does not invent missing fields", () => {
    render(
      <SteadfastCard
        ext={ok({ returnRatio: null, volumeRange: null, totalReports: null })}
        pending={false}
        onCheck={() => {}}
      />,
    );
    expect(screen.getAllByText("Not provided").length).toBe(2);
    expect(screen.getByText("–")).toBeTruthy();
  });
  it("shows loading, error and empty states", () => {
    const { rerender } = render(<SteadfastCard ext={null} pending onCheck={() => {}} />);
    expect(screen.getByRole("status")).toBeTruthy();
    rerender(
      <SteadfastCard ext={{ ok: false, source: "x", error: "Limit used up" }} pending={false} onCheck={() => {}} />,
    );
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
        pending={false}
        onCheck={() => {}}
      />,
    );
    expect(screen.getByText(/no delivery history for this number yet/)).toBeTruthy();
  });
});

describe("RiskCheck", () => {
  it("never asks Steadfast on its own; only a click does", async () => {
    actions.checkExternalSteadfast.mockResolvedValue({ ok: false, source: "x", error: "Limit used up" });
    actions.refreshExternalSteadfast.mockResolvedValue({ ok: false, source: "x", error: "Limit used up" });
    render(<RiskCheck phone="01712345678" />);
    await waitFor(() => expect(actions.checkRisk).toHaveBeenCalled());
    expect(actions.checkExternalSteadfast).not.toHaveBeenCalled();
    expect(screen.getByText(/Not checked yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check Steadfast history" }));
    await waitFor(() => expect(actions.checkExternalSteadfast).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole("button", { name: "Refresh from Steadfast" }));
    await waitFor(() => expect(actions.refreshExternalSteadfast).toHaveBeenCalledTimes(1));
  });

  it("no longer lists Pathao or RedX customer history", () => {
    render(<RiskCheck phone="01712345678" />);
    expect(screen.queryByText(/RedX/)).toBeNull();
    expect(screen.queryByText(/Not available/)).toBeNull();
  });
});
