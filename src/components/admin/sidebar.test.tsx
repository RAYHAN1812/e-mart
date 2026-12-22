import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MobileNavDrawer } from "./sidebar";

describe("MobileNavDrawer", () => {
  it("closes after any link inside is chosen, and stays open for other clicks", () => {
    const { container } = render(
      <MobileNavDrawer>
        <nav>
          <a href="#orders">Orders</a>
          <ul>
            <li>
              <a href="#incomplete">Incomplete orders</a>
            </li>
          </ul>
          <p>Group heading</p>
        </nav>
      </MobileNavDrawer>,
    );
    const details = container.querySelector("details") as HTMLDetailsElement;
    for (const name of ["Orders", "Incomplete orders"]) {
      details.open = true;
      fireEvent(details, new Event("toggle"));
      expect(details.open).toBe(true);
      fireEvent.click(screen.getByText("Group heading"));
      expect(details.open).toBe(true);
      fireEvent.click(screen.getByText(name));
      expect(details.open).toBe(false);
    }
  });
});
