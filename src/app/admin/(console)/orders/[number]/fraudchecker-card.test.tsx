// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FraudCheckState } from "@/lib/admin/fraudchecker";

const actions = vi.hoisted(() => ({ peekFraudCheck: vi.fn(), checkFraudRisk: vi.fn() }));
vi.mock("./risk-actions", () => actions);
import { FraudCheckerCard } from "./fraudchecker-card";

const ok = (over = {}, fromCache = false): FraudCheckState => ({
  state: "ok",
  source: "FraudChecker.link",
  checkedAt: "2026-12-21T05:00:00Z",
  fromCache,
  data: {
    phone: "01712345678",
    totalParcels: 9,
    totalDelivered: 8,
    totalCancelled: 1,
    deliveryRate: 88.89,
    riskStatus: "Brand New Status",
    pathao: { total: 4, delivered: 4, cancelled: 0 },
    steadfast: { total: 5, delivered: 4, cancelled: 1 },
    ...over,
  },
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("FraudCheckerCard", () => {
  it("on open only reads the saved copy; it never runs a check", async () => {
    actions.peekFraudCheck.mockResolvedValue({ state: "none" });
    render(<FraudCheckerCard phone="01712345678" />);
    expect(await screen.findByRole("button", { name: "Check Fraud Risk" })).toBeTruthy();
    expect(actions.peekFraudCheck).toHaveBeenCalledTimes(1);
    expect(actions.peekFraudCheck).toHaveBeenCalledWith("01712345678");
    expect(actions.checkFraudRisk).not.toHaveBeenCalled();
  });

  it("shows a saved result immediately, with Refresh Fraud Check", async () => {
    actions.peekFraudCheck.mockResolvedValue(ok({}, true));
    render(<FraudCheckerCard phone="01712345678" />);
    expect(await screen.findByText("88.89%")).toBeTruthy();
    expect(screen.getByText("Brand New Status")).toBeTruthy();
    expect(screen.getByText("9")).toBeTruthy();
    expect(screen.getByText(/saved copy/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh Fraud Check" })).toBeTruthy();
    expect(actions.checkFraudRisk).not.toHaveBeenCalled();
  });

  it("click runs the check in place, then offers refresh; refresh asks again", async () => {
    actions.peekFraudCheck.mockResolvedValue({ state: "none" });
    actions.checkFraudRisk.mockResolvedValue(ok());
    render(<FraudCheckerCard phone="01712345678" />);
    fireEvent.click(await screen.findByRole("button", { name: "Check Fraud Risk" }));
    await waitFor(() => expect(actions.checkFraudRisk).toHaveBeenCalledWith("01712345678", false));
    fireEvent.click(await screen.findByRole("button", { name: "Refresh Fraud Check" }));
    await waitFor(() => expect(actions.checkFraudRisk).toHaveBeenLastCalledWith("01712345678", true));
    expect(actions.checkFraudRisk).toHaveBeenCalledTimes(2);
  });

  it('shows "Not provided" for missing values and never invents returned parcels', async () => {
    actions.peekFraudCheck.mockResolvedValue(
      ok({ totalCancelled: null, deliveryRate: null, riskStatus: null, pathao: null }),
    );
    render(<FraudCheckerCard phone="01712345678" />);
    await screen.findByText("Total parcels");
    expect(screen.getAllByText("Not provided").length).toBeGreaterThanOrEqual(5);
    expect(screen.queryByText(/^returned/i)).toBeNull();
  });

  it("shows API errors and still lets the admin try again", async () => {
    actions.peekFraudCheck.mockResolvedValue({ state: "none" });
    actions.checkFraudRisk.mockResolvedValue({ state: "error", source: "x", error: "FraudChecker took too long" });
    render(<FraudCheckerCard phone="01712345678" />);
    fireEvent.click(await screen.findByRole("button", { name: "Check Fraud Risk" }));
    expect((await screen.findByRole("alert")).textContent).toContain("took too long");
    expect(screen.getByRole("button", { name: "Check Fraud Risk" })).toBeTruthy();
  });
});
