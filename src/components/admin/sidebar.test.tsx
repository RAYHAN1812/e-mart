import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { adminNav } from "@/lib/admin/nav";
import { AdminSidebarNav, MobileNavDrawer } from "./sidebar";

let path = "/admin";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

const links = adminNav.flatMap((g) => g.items);
function drawer() {
  const { container } = render(
    <MobileNavDrawer>
      <AdminSidebarNav groups={adminNav} />
    </MobileNavDrawer>,
  );
  // jsdom can't follow links; the browser test covers the navigation itself.
  container.addEventListener("click", (e) => e.preventDefault());
  const details = container.querySelector("details") as HTMLDetailsElement;
  const open = () => {
    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect(details.open).toBe(true);
  };
  return { details, open };
}

describe("MobileNavDrawer", () => {
  it("closes after every single sidebar link", () => {
    const { details, open } = drawer();
    expect(links.length).toBeGreaterThan(20);
    for (const l of links) {
      open();
      fireEvent.click(screen.getByRole("link", { name: l.label }));
      expect([l.label, details.open]).toEqual([l.label, false]);
    }
  });

  it("stays open for clicks that aren't links, and closes on Escape or a tap outside", () => {
    const { details, open } = drawer();
    open();
    fireEvent.click(screen.getByText("Catalog"));
    fireEvent.pointerDown(screen.getByText("Catalog"));
    expect(details.open).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(details.open).toBe(false);
    open();
    fireEvent.pointerDown(document.body);
    expect(details.open).toBe(false);
  });
});

describe("AdminSidebarNav", () => {
  it("highlights exactly the current page's link", () => {
    for (const l of links) {
      path = l.href;
      const { unmount } = render(<AdminSidebarNav groups={adminNav} />);
      const current = screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
      expect(current.map((a) => a.getAttribute("href"))).toEqual([l.href]);
      unmount();
    }
  });
});
