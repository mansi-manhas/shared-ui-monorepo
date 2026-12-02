import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UserMenu } from "../UserMenu";

describe("UserMenu", () => {
  it("renders a trigger named after the user, showing their name, email and initials", () => {
    render(<UserMenu name="Ada Lovelace" email="ada@example.com" items={[]} />);

    const trigger = screen.getByRole("button", { name: "Open menu for Ada Lovelace" });
    expect(within(trigger).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(trigger).getByText("ada@example.com")).toBeInTheDocument();
    expect(within(trigger).getByText("AL")).toBeInTheDocument();
  });

  it("omits the email line when no email is given", () => {
    render(<UserMenu name="Ada Lovelace" items={[]} />);
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
  });

  it("shows the avatar image, described by the user's name, when avatarUrl is given", () => {
    render(<UserMenu name="Ada Lovelace" avatarUrl="https://example.com/ada.png" items={[]} />);
    expect(screen.getByRole("img", { name: "Ada Lovelace" })).toHaveAttribute("src", "https://example.com/ada.png");
  });

  it("exposes the trigger as a closed menu button", () => {
    render(<UserMenu name="Ada Lovelace" items={[]} />);
    const trigger = screen.getByRole("button", { name: "Open menu for Ada Lovelace" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("opens the menu and calls the chosen item's onClick", async () => {
    const user = userEvent.setup();
    const onSignOut = vi.fn();
    render(
      <UserMenu
        name="Ada Lovelace"
        items={[
          { id: "profile", label: "Profile" },
          { id: "signout", label: "Sign out", onClick: onSignOut, destructive: true, divider: true },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Open menu for Ada Lovelace" }));
    expect(screen.getByRole("button", { name: "Open menu for Ada Lovelace", hidden: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Profile" })).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Sign out" }));

    expect(onSignOut).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  it("opens with Enter from the keyboard and closes with Escape", async () => {
    const user = userEvent.setup();
    render(<UserMenu name="Ada Lovelace" items={[{ id: "profile", label: "Profile" }]} />);

    await user.tab();
    const trigger = screen.getByRole("button", { name: "Open menu for Ada Lovelace" });
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("menu")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
