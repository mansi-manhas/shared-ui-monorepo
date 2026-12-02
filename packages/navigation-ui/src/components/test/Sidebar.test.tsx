import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Sidebar } from "../Sidebar";
import type { SidebarItem } from "../../types";
import { renderWithRouter } from "../../test/renderWithRouter";

const items: SidebarItem[] = [
  { id: "home", label: "Home", href: "/home", icon: <span aria-hidden="true">H</span> },
  {
    id: "settings",
    label: "Settings",
    icon: <span aria-hidden="true">S</span>,
    children: [
      { id: "profile", label: "Profile", href: "/settings/profile" },
      { id: "billing", label: "Billing", href: "/settings/billing" },
    ],
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Sidebar", () => {
  it("renders a named navigation landmark with links for items that have an href", () => {
    renderWithRouter(<Sidebar items={items} />);

    const nav = screen.getByRole("navigation", { name: "Sidebar navigation" });
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/home");
  });

  it("renders items without an href as buttons and calls their onClick", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<Sidebar items={[{ id: "logout", label: "Log out", onClick }]} />);

    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps nested items hidden until their parent is expanded, and hides them again on a second click", async () => {
    const user = userEvent.setup();
    renderWithRouter(<Sidebar items={items} />);

    expect(screen.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument();

    const parent = screen.getByRole("button", { name: "Settings" });
    await user.click(parent);
    expect(await screen.findByRole("link", { name: "Profile" })).toHaveAttribute("href", "/settings/profile");
    expect(screen.getByRole("link", { name: "Billing" })).toHaveAttribute("href", "/settings/billing");

    await user.click(parent);
    await waitFor(() => expect(screen.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument());
  });

  it("starts with an active parent expanded", () => {
    renderWithRouter(<Sidebar items={[{ ...items[1]!, active: true }]} />);
    expect(screen.getByRole("link", { name: "Profile" })).toBeInTheDocument();
  });

  it("renders a parent with an href as a toggle button rather than a link, and still calls its onClick", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<Sidebar items={[{ ...items[1]!, href: "/settings", onClick }]} />);

    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(await screen.findByRole("link", { name: "Profile" })).toBeInTheDocument();
  });

  it("hides the expand/collapse glyph from assistive technology", () => {
    renderWithRouter(<Sidebar items={items} />);
    // The accessible name is exactly the label: the ▸ glyph is aria-hidden.
    expect(screen.getByRole("button", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText("▸")).toHaveAttribute("aria-hidden", "true");
  });

  describe("collapsed", () => {
    it("hides the visible labels but keeps each item named by its label", () => {
      renderWithRouter(<Sidebar items={items} collapsed />);

      expect(screen.queryByText("Home")).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/home");
      expect(screen.getByRole("button", { name: "Settings" })).toBeInTheDocument();
    });

    it("does not show nested items, even under an active parent", () => {
      renderWithRouter(<Sidebar items={[{ ...items[1]!, active: true }]} collapsed />);
      expect(screen.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument();
    });
  });

  describe("collapse toggle", () => {
    it("is not rendered without onToggleCollapsed", () => {
      renderWithRouter(<Sidebar items={items} />);
      expect(screen.queryByRole("button", { name: /sidebar/i })).not.toBeInTheDocument();
    });

    it("is labelled with the next action", () => {
      const { rerender } = renderWithRouter(<Sidebar items={items} onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeInTheDocument();

      rerender(<Sidebar items={items} collapsed onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    });

    it("calls onToggleCollapsed when clicked", async () => {
      const user = userEvent.setup();
      const onToggleCollapsed = vi.fn();
      renderWithRouter(<Sidebar items={items} onToggleCollapsed={onToggleCollapsed} />);

      await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
      expect(onToggleCollapsed).toHaveBeenCalledOnce();
    });

    it("calls onToggleCollapsed from the keyboard", async () => {
      const user = userEvent.setup();
      const onToggleCollapsed = vi.fn();
      renderWithRouter(<Sidebar items={[{ id: "a", label: "A" }]} onToggleCollapsed={onToggleCollapsed} />);

      await user.tab(); // item "A"
      await user.tab();
      expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveFocus();
      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      expect(onToggleCollapsed).toHaveBeenCalledTimes(2);
    });

    // BUG: components.md requires toggle buttons to set `aria-expanded` (or `aria-pressed`) in
    // addition to the next-action label. The collapse toggle at Sidebar.tsx:94-98 sets only
    // `aria-label`.
    it.fails("exposes its state with aria-expanded", () => {
      const { rerender } = renderWithRouter(<Sidebar items={items} onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveAttribute("aria-expanded", "true");

      rerender(<Sidebar items={items} collapsed onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
    });
  });

  describe("keyboard", () => {
    it("activates a leaf item with Enter after tabbing to it", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      renderWithRouter(<Sidebar items={[{ id: "logout", label: "Log out", onClick }]} />);

      await user.tab();
      expect(screen.getByRole("button", { name: "Log out" })).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(onClick).toHaveBeenCalledOnce();
    });

    it("expands a parent with Enter", async () => {
      const user = userEvent.setup();
      renderWithRouter(<Sidebar items={[items[1]!]} />);

      await user.tab();
      expect(screen.getByRole("button", { name: "Settings" })).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(await screen.findByRole("link", { name: "Profile" })).toBeInTheDocument();
    });
  });

  // BUG: components.md says "Mark the current item with aria-current="page"". Sidebar only passes
  // `selected` to ListItemButton (Sidebar.tsx:31), which is visual only, so the active item is not
  // announced as the current page.
  it.fails("marks the active item with aria-current=page", () => {
    renderWithRouter(<Sidebar items={[{ id: "home", label: "Home", href: "/home", active: true }]} />);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  });

  // BUG: components.md requires toggles to set `aria-expanded`. Parent items expand and collapse
  // their children, but the ListItemButton at Sidebar.tsx:28-37 never sets `aria-expanded`.
  it.fails("exposes a parent item's expanded state with aria-expanded", async () => {
    const user = userEvent.setup();
    renderWithRouter(<Sidebar items={[items[1]!]} />);

    const parent = screen.getByRole("button", { name: "Settings" });
    expect(parent).toHaveAttribute("aria-expanded", "false");
    await user.click(parent);
    expect(parent).toHaveAttribute("aria-expanded", "true");
  });

  it("does not log a deprecation warning (Sidebar is not deprecated yet)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderWithRouter(<Sidebar items={items} />);
    expect(warn).not.toHaveBeenCalled();
  });
});
