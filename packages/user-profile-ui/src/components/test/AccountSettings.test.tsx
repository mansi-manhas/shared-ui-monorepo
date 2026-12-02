import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { AccountSettings, type NotificationPreferences } from "../AccountSettings";

const prefs: NotificationPreferences = {
  productUpdates: true,
  securityAlerts: false,
  marketingEmails: false,
};

describe("AccountSettings", () => {
  it("shows a checkbox per notification preference reflecting its value", () => {
    render(<AccountSettings notifications={prefs} onNotificationsChange={() => {}} />);
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Product updates" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Security alerts" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Marketing emails" })).not.toBeChecked();
  });

  it("calls onNotificationsChange with only the clicked preference toggled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<AccountSettings notifications={prefs} onNotificationsChange={onChange} />);

    await user.click(screen.getByRole("checkbox", { name: "Security alerts" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...prefs, securityAlerts: true });

    await user.click(screen.getByRole("checkbox", { name: "Product updates" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...prefs, productUpdates: false });

    await user.click(screen.getByRole("checkbox", { name: "Marketing emails" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...prefs, marketingEmails: true });

    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("toggles a preference with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<AccountSettings notifications={prefs} onNotificationsChange={onChange} />);
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Product updates" })).toHaveFocus();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith({ ...prefs, productUpdates: false });
  });

  it("disables the checkboxes and ignores clicks while saving", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const onChange = vi.fn();
    render(<AccountSettings notifications={prefs} onNotificationsChange={onChange} savingNotifications />);
    for (const name of ["Product updates", "Security alerts", "Marketing emails"]) {
      const checkbox = screen.getByRole("checkbox", { name });
      expect(checkbox).toBeDisabled();
      await user.click(checkbox);
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  it("hides the security and danger sections when their callbacks are omitted", () => {
    render(<AccountSettings notifications={prefs} onNotificationsChange={() => {}} />);
    expect(screen.queryByText("Security")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change password" })).not.toBeInTheDocument();
    expect(screen.queryByText("Danger zone")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete account" })).not.toBeInTheDocument();
  });

  it("calls onChangePassword when Change password is clicked", async () => {
    const user = userEvent.setup();
    const onChangePassword = vi.fn();
    render(
      <AccountSettings notifications={prefs} onNotificationsChange={() => {}} onChangePassword={onChangePassword} />,
    );
    expect(screen.getByText("Security")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(onChangePassword).toHaveBeenCalledOnce();
  });

  it("calls onDeleteAccount when Delete account is clicked", async () => {
    const user = userEvent.setup();
    const onDeleteAccount = vi.fn();
    render(
      <AccountSettings notifications={prefs} onNotificationsChange={() => {}} onDeleteAccount={onDeleteAccount} />,
    );
    expect(screen.getByText("Danger zone")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete account" }));
    expect(onDeleteAccount).toHaveBeenCalledOnce();
  });

  it.each(["{Enter}", " "])("activates the account buttons with %j", async (key) => {
    const user = userEvent.setup();
    const onChangePassword = vi.fn();
    const onDeleteAccount = vi.fn();
    render(
      <AccountSettings
        notifications={prefs}
        onNotificationsChange={() => {}}
        onChangePassword={onChangePassword}
        onDeleteAccount={onDeleteAccount}
      />,
    );
    // Three checkboxes come first in tab order.
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "Change password" })).toHaveFocus();
    await user.keyboard(key);
    expect(onChangePassword).toHaveBeenCalledOnce();

    await user.tab();
    expect(screen.getByRole("button", { name: "Delete account" })).toHaveFocus();
    await user.keyboard(key);
    expect(onDeleteAccount).toHaveBeenCalledOnce();
  });
});
