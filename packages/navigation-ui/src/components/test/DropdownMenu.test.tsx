import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DropdownMenu, type DropdownMenuItem } from "../DropdownMenu";

/**
 * MUI moves focus to the first item when a menu opens, but under jsdom its focus trap leaves focus
 * on the menu surface instead. That is MUI's behavior, not ours, so put focus on the item directly.
 */
function focusMenuItem(name: string) {
  act(() => screen.getByRole("menuitem", { name }).focus());
}

function renderMenu(items: DropdownMenuItem[], triggerOnClick?: () => void) {
  return render(
    <DropdownMenu
      trigger={
        <button type="button" onClick={triggerOnClick}>
          Actions
        </button>
      }
      items={items}
    />,
  );
}

describe("DropdownMenu", () => {
  it("renders the trigger as a closed menu button", () => {
    renderMenu([{ id: "edit", label: "Edit" }]);

    const trigger = screen.getByRole("button", { name: "Actions" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("opens a menu with one item per entry when the trigger is clicked", async () => {
    const user = userEvent.setup();
    renderMenu([
      { id: "edit", label: "Edit" },
      { id: "delete", label: "Delete", destructive: true },
    ]);

    await user.click(screen.getByRole("button", { name: "Actions" }));

    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
    // The menu is portalled and the rest of the page is aria-hidden while it's open.
    expect(screen.getByRole("button", { name: "Actions", hidden: true })).toHaveAttribute("aria-expanded", "true");
  });

  it("still calls the trigger's own onClick", async () => {
    const user = userEvent.setup();
    const triggerOnClick = vi.fn();
    renderMenu([{ id: "edit", label: "Edit" }], triggerOnClick);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    expect(triggerOnClick).toHaveBeenCalledOnce();
    expect(await screen.findByRole("menu")).toBeInTheDocument();
  });

  it("renders an item's icon and a divider above items that ask for one", async () => {
    const user = userEvent.setup();
    renderMenu([
      { id: "edit", label: "Edit", icon: <span>E</span> },
      { id: "delete", label: "Delete", divider: true },
    ]);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "E Edit" })).toContainElement(within(menu).getByText("E"));
    expect(within(menu).getAllByRole("separator")).toHaveLength(1);
  });

  it("calls the item's onClick and closes the menu when an item is chosen", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    renderMenu([{ id: "edit", label: "Edit", onClick: onEdit }]);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));

    expect(onEdit).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Actions" })).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the menu when an item without onClick is chosen", async () => {
    const user = userEvent.setup();
    renderMenu([{ id: "noop", label: "Nothing" }]);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Nothing" }));
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  it("marks disabled items and skips them during keyboard navigation", async () => {
    const user = userEvent.setup();
    const onDisabled = vi.fn();
    const onLast = vi.fn();
    renderMenu([
      { id: "first", label: "First" },
      { id: "disabled", label: "Unavailable", disabled: true, onClick: onDisabled },
      { id: "last", label: "Last", onClick: onLast },
    ]);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    expect(await screen.findByRole("menuitem", { name: "Unavailable" })).toHaveAttribute("aria-disabled", "true");

    focusMenuItem("First");
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(onLast).toHaveBeenCalledOnce();
    expect(onDisabled).not.toHaveBeenCalled();
  });

  describe("keyboard", () => {
    it("opens from the keyboard and activates an item with Enter", async () => {
      const user = userEvent.setup();
      const onDelete = vi.fn();
      renderMenu([
        { id: "edit", label: "Edit" },
        { id: "delete", label: "Delete", onClick: onDelete },
      ]);

      await user.tab();
      expect(screen.getByRole("button", { name: "Actions" })).toHaveFocus();
      await user.keyboard("{Enter}");

      expect(await screen.findByRole("menu")).toBeInTheDocument();
      focusMenuItem("Edit");
      await user.keyboard("{ArrowDown}");
      await user.keyboard("{Enter}");

      expect(onDelete).toHaveBeenCalledOnce();
      await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    });

    it("opens with Space", async () => {
      const user = userEvent.setup();
      renderMenu([{ id: "edit", label: "Edit" }]);

      await user.tab();
      await user.keyboard(" ");
      expect(await screen.findByRole("menu")).toBeInTheDocument();
    });

    it("closes with Escape and returns focus to the trigger", async () => {
      const user = userEvent.setup();
      renderMenu([{ id: "edit", label: "Edit" }]);

      await user.click(screen.getByRole("button", { name: "Actions" }));
      await screen.findByRole("menu");
      await user.keyboard("{Escape}");

      await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
      const trigger = screen.getByRole("button", { name: "Actions" });
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      await waitFor(() => expect(trigger).toHaveFocus());
    });
  });
});
