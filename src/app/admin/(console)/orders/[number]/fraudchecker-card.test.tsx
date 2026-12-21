// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FraudCheckState } from "@/lib/admin/fraudchecker";

const actions = vi.hoisted(() => ({ checkFraudRisk: vi.fn() }));
vi.mock("./risk-actions", () => actions);
import { FraudCheckerCard } from "./fraudchecker-card";

const ok = (over = {}): FraudCheckState => ({
  state: "ok",
  source: "FraudChecker.link",
  checkedAt: "2026-12-21T05:00:00Z",
  data: {
    phone: "01712345678",
    totalParcels: 9,
    totalDelivered: 8,
    totalCancelled: 1,
    deliveryRate: 88.89,
    riskStatus: "Brand New Status",
    couriers: [
      { name: "Pathao", total: 4, delivered: 4, cancelled: 0 },
      { name: "Steadfast", total: 5, delivered: 4, cancelled: 1 },
    ],
    ...over,
  },
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("FraudCheckerCard", () => {
  it("loads on its own when it appears, shows every statistic, and has no buttons", async () => {
    actions.checkFraudRisk.mockResolvedValue(ok());
    render(<FraudCheckerCard phone="01712345678" />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(await screen.findByText("88.89%")).toBeTruthy();
    expect(actions.checkFraudRisk).toHaveBeenCalledWith("01712345678");
    expect(screen.getByText("Brand New Status")).toBeTruthy();
    expect(screen.getByText("9")).toBeTruthy();
    expect(screen.getByText("Pathao")).toBeTruthy();
    expect(screen.getByText("Steadfast")).toBeTruthy();
    expect(screen.getByText(/Source: FraudChecker.link/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("asks the server once even when two cards for the same phone render together", async () => {
    actions.checkFraudRisk.mockResolvedValue(ok());
    render(
      <>
        <FraudCheckerCard phone="01712345678" />
        <FraudCheckerCard phone="01712345678" />
      </>,
    );
    await waitFor(() => expect(screen.getAllByText("88.89%").length).toBe(2));
    expect(actions.checkFraudRisk).toHaveBeenCalledTimes(1);
  });

  it('shows "Not provided" for missing values and never invents returned parcels', async () => {
    actions.checkFraudRisk.mockResolvedValue(
      ok({ totalCancelled: null, deliveryRate: null, riskStatus: null, couriers: [] }),
    );
    render(<FraudCheckerCard phone="01712345679" />);
    await screen.findByText("Total parcels");
    expect(screen.getAllByText("Not provided").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText("Courier breakdown: Not provided")).toBeTruthy();
    expect(screen.queryByText(/^returned/i)).toBeNull();
  });

  it("shows API and limit errors clearly", async () => {
    actions.checkFraudRisk.mockResolvedValue({ state: "error", source: "x", error: "FraudChecker lookups are paused" });
    render(<FraudCheckerCard phone="01712345670" />);
    expect((await screen.findByRole("alert")).textContent).toContain("lookups are paused");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
