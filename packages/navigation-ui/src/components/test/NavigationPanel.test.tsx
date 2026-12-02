import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NavigationPanel, type NavigationSection } from "../NavigationPanel";
import { Sidebar } from "../Sidebar";
import { renderWithRouter } from "../../test/renderWithRouter";

const sections: NavigationSection[] = [
  {
    id: "main",
    items: [
      { id: "home", label: "Home", href: "/home", icon: <span aria-hidden="true">H</span> },
      { id: "inbox", label: "Inbox", href: "/inbox", icon: <span aria-hidden="true">I</span> },
    ],
  },
  {
    id: "admin",
    label: "Administration",
    items: [{ id: "users", label: "Users", href: "/admin/users", icon: <span aria-hidden="true">U</span> }],
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

function linkSummary(nav: HTMLElement) {
  return within(nav)
    .getAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href")]);
}

describe("NavigationPanel", () => {
  it("renders a named navigation landmark with a link per item", () => {
    renderWithRouter(<NavigationPanel sections={sections} />);

    const nav = screen.getByRole("navigation", { name: "Sidebar navigation" });
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/home");
    expect(within(nav).getByRole("link", { name: "Inbox" })).toHaveAttribute("href", "/inbox");
    expect(within(nav).getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
  });

  it("shows section headers for labelled sections only", () => {
    renderWithRouter(<NavigationPanel sections={sections} />);
    expect(screen.getByText("Administration")).toBeInTheDocument();
  });

  it("renders items without an href as buttons and calls their onClick", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<NavigationPanel sections={[{ id: "s", items: [{ id: "out", label: "Log out", onClick }] }]} />);

    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("activates a button item with Enter after tabbing to it", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<NavigationPanel sections={[{ id: "s", items: [{ id: "out", label: "Log out", onClick }] }]} />);

    await user.tab();
    expect(screen.getByRole("button", { name: "Log out" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledOnce();
  });

  describe("collapsed", () => {
    it("hides labels and section headers but keeps each item named by its label", () => {
      renderWithRouter(<NavigationPanel sections={sections} collapsed />);

      expect(screen.queryByText("Administration")).not.toBeInTheDocument();
      expect(screen.queryByText("Home")).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/home");
      expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
    });
  });

  describe("collapse toggle", () => {
    it("is not rendered without onToggleCollapsed", () => {
      renderWithRouter(<NavigationPanel sections={sections} />);
      expect(screen.queryByRole("button", { name: /sidebar/i })).not.toBeInTheDocument();
    });

    it("is labelled with the next action", () => {
      const { rerender } = renderWithRouter(<NavigationPanel sections={sections} onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeInTheDocument();

      rerender(<NavigationPanel sections={sections} collapsed onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    });

    it("calls onToggleCollapsed when clicked", async () => {
      const user = userEvent.setup();
      const onToggleCollapsed = vi.fn();
      renderWithRouter(<NavigationPanel sections={sections} onToggleCollapsed={onToggleCollapsed} />);

      await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
      expect(onToggleCollapsed).toHaveBeenCalledOnce();
    });

    it("calls onToggleCollapsed from the keyboard", async () => {
      const user = userEvent.setup();
      const onToggleCollapsed = vi.fn();
      renderWithRouter(
        <NavigationPanel sections={[{ id: "s", items: [{ id: "a", label: "A" }] }]} onToggleCollapsed={onToggleCollapsed} />,
      );

      await user.tab(); // item "A"
      await user.tab();
      expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveFocus();
      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      expect(onToggleCollapsed).toHaveBeenCalledTimes(2);
    });

    // BUG: components.md requires toggle buttons to set `aria-expanded` (or `aria-pressed`) in
    // addition to the next-action label. The collapse toggle at NavigationPanel.tsx:92-96 sets only
    // `aria-label`.
    it.fails("exposes its state with aria-expanded", () => {
      const { rerender } = renderWithRouter(<NavigationPanel sections={sections} onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveAttribute("aria-expanded", "true");

      rerender(<NavigationPanel sections={sections} collapsed onToggleCollapsed={() => {}} />);
      expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
    });
  });

  // BUG: components.md says "Mark the current item with aria-current="page"". NavigationPanel only
  // passes `selected` to ListItemButton (NavigationPanel.tsx:34), which is visual only.
  it.fails("marks the active item with aria-current=page", () => {
    renderWithRouter(
      <NavigationPanel sections={[{ id: "s", items: [{ id: "home", label: "Home", href: "/home", active: true }] }]} />,
    );
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  });

  it("sets displayName", () => {
    expect(NavigationPanel.displayName).toBe("NavigationPanel");
  });

  describe("as the replacement for Sidebar", () => {
    it("renders the same links as Sidebar for the same flat items", () => {
      const flatItems = sections.flatMap((section) => section.items);

      const sidebar = renderWithRouter(<Sidebar items={flatItems} />);
      const sidebarLinks = linkSummary(screen.getByRole("navigation", { name: "Sidebar navigation" }));
      sidebar.unmount();

      renderWithRouter(<NavigationPanel sections={[{ id: "all", items: flatItems }]} />);
      expect(linkSummary(screen.getByRole("navigation", { name: "Sidebar navigation" }))).toEqual(sidebarLinks);
    });

    it("does not log a warning", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      renderWithRouter(<NavigationPanel sections={sections} />);
      expect(warn).not.toHaveBeenCalled();
    });
  });
});
