import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Navbar } from "../Navbar";
import type { NavItem } from "../../types";
import { renderWithRouter } from "../../test/renderWithRouter";

const items: NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: "/dashboard", active: true },
  { id: "reports", label: "Reports", href: "/reports" },
];

/**
 * The menu button is only displayed below the `md` breakpoint (`display: { md: "none" }`) and jsdom
 * renders at desktop width, so it is display:none here. Hidden elements get an empty computed
 * accessible name, so `getByRole(..., { name })` can't find it; `getByLabelText` matches its
 * `aria-label` directly. While the drawer is open the bar is also aria-hidden behind the modal.
 */
function menuButton() {
  const button = screen.getByLabelText("Open navigation menu");
  expect(button.tagName).toBe("BUTTON");
  return button;
}

/** The drawer's item list. While the drawer is open it is the only accessible list on the page. */
function drawerList() {
  return screen.findByRole("list");
}

describe("Navbar", () => {
  it("renders the logo", () => {
    renderWithRouter(<Navbar logo={<span>Acme</span>} />);
    expect(screen.getByText("Acme")).toBeInTheDocument();
  });

  it("renders items with an href as links", () => {
    renderWithRouter(<Navbar logo="Acme" items={items} />);
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute("href", "/reports");
  });

  it("marks only the active item with aria-current=page", () => {
    renderWithRouter(<Navbar logo="Acme" items={items} />);
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Reports" })).not.toHaveAttribute("aria-current");
  });

  it("renders items without an href as buttons and calls their onClick", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<Navbar logo="Acme" items={[{ id: "help", label: "Help", onClick }]} />);

    await user.click(screen.getByRole("button", { name: "Help" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("activates a button item with Enter after tabbing to it", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<Navbar logo="Acme" items={[{ id: "help", label: "Help", onClick }]} />);

    await user.tab();
    expect(screen.getByRole("button", { name: "Help" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("renders userActions in the bar", () => {
    renderWithRouter(<Navbar logo="Acme" userActions={<button type="button">Account</button>} />);
    expect(screen.getByRole("button", { name: "Account" })).toBeInTheDocument();
  });

  describe("mobile menu", () => {
    it("has a labelled, collapsed menu button", () => {
      renderWithRouter(<Navbar logo="Acme" items={items} />);
      expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    });

    it("opens a drawer with the items and userActions, and updates aria-expanded", async () => {
      const user = userEvent.setup();
      renderWithRouter(<Navbar logo="Acme" items={items} userActions={<button type="button">Account</button>} />);

      await user.click(menuButton());

      const list = await drawerList();
      expect(within(list).getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
      expect(within(list).getByRole("link", { name: "Reports" })).toHaveAttribute("href", "/reports");
      // The bar's copy of userActions is aria-hidden behind the modal, so this is the drawer's copy.
      expect(screen.getByRole("button", { name: "Account" })).toBeInTheDocument();
      expect(menuButton()).toHaveAttribute("aria-expanded", "true");
    });

    it("calls the item's onClick and closes the drawer when a drawer item is chosen", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      renderWithRouter(<Navbar logo="Acme" items={[{ id: "help", label: "Help", onClick }]} />);

      await user.click(menuButton());
      const list = await drawerList();
      await user.click(within(list).getByRole("button", { name: "Help" }));

      expect(onClick).toHaveBeenCalledOnce();
      await waitFor(() => expect(menuButton()).toHaveAttribute("aria-expanded", "false"));
      await waitFor(() => expect(screen.queryByRole("list")).not.toBeInTheDocument());
    });

    // Opening the drawer from the keyboard isn't covered: jsdom always treats the menu button as
    // display:none (it ignores the breakpoint media query) and refuses to focus it.
    it("closes the drawer with Escape", async () => {
      const user = userEvent.setup();
      renderWithRouter(<Navbar logo="Acme" items={items} />);

      await user.click(menuButton());
      const list = await drawerList();
      expect(within(list).getByRole("link", { name: "Reports" })).toBeInTheDocument();

      await user.keyboard("{Escape}");
      await waitFor(() => expect(menuButton()).toHaveAttribute("aria-expanded", "false"));
      await waitFor(() => expect(screen.queryByRole("list")).not.toBeInTheDocument());
    });

    it("lets the user tab to the drawer's items once it is open", async () => {
      const user = userEvent.setup();
      renderWithRouter(<Navbar logo="Acme" items={items} />);

      await user.click(menuButton());
      const list = await drawerList();
      await user.tab();
      expect(within(list).getByRole("link", { name: "Dashboard" })).toHaveFocus();
    });

    // BUG: components.md says "Mark the current item with aria-current="page"". The desktop links
    // do (Navbar.tsx:30), but the drawer's ListItemButton only gets `selected` (Navbar.tsx:79),
    // which is visual only, so the current page isn't announced in the mobile menu.
    it.fails("marks the active drawer item with aria-current=page", async () => {
      const user = userEvent.setup();
      renderWithRouter(<Navbar logo="Acme" items={items} />);

      await user.click(menuButton());
      const list = await drawerList();
      expect(within(list).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    });
  });
});
