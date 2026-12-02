import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResetPasswordForm } from "../ResetPasswordForm";

const newPasswordField = () => screen.getByLabelText(/^New password/, { selector: "input" });
const confirmField = () => screen.getByLabelText(/^Confirm new password/, { selector: "input" });
const submitButton = () => screen.getByRole("button", { name: "Reset password" });

describe("ResetPasswordForm", () => {
  it("renders a heading, two masked password fields and a submit button", () => {
    render(<ResetPasswordForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Set a new password" })).toBeInTheDocument();
    for (const field of [newPasswordField(), confirmField()]) {
      expect(field).toHaveAttribute("type", "password");
      expect(field).toHaveAttribute("autocomplete", "new-password");
      expect(field).toBeRequired();
    }
    expect(screen.getAllByRole("button", { name: "Show password" })).toHaveLength(2);
    expect(submitButton()).toHaveAttribute("type", "submit");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows errorMessage and successMessage as alerts", () => {
    render(<ResetPasswordForm onSubmit={vi.fn()} errorMessage="Link expired" successMessage="Password updated" />);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent("Link expired");
    expect(alerts[1]).toHaveTextContent("Password updated");
  });

  it("blocks submit and shows an error when the new password is empty", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ResetPasswordForm onSubmit={onSubmit} />);

    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(newPasswordField()).toHaveAttribute("aria-invalid", "true");
    expect(newPasswordField()).toHaveAccessibleDescription("Password is required");
    expect(confirmField()).toHaveAttribute("aria-invalid", "false");
  });

  it("blocks submit when the new password is shorter than 8 characters", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ResetPasswordForm onSubmit={onSubmit} />);

    await user.type(newPasswordField(), "short");
    await user.type(confirmField(), "short");
    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(newPasswordField()).toHaveAccessibleDescription("Password must be at least 8 characters");
  });

  it("blocks submit when the passwords do not match", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ResetPasswordForm onSubmit={onSubmit} />);

    await user.type(newPasswordField(), "longenough1");
    await user.type(confirmField(), "longenough2");
    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(newPasswordField()).toHaveAttribute("aria-invalid", "false");
    expect(confirmField()).toHaveAttribute("aria-invalid", "true");
    expect(confirmField()).toHaveAccessibleDescription("Passwords do not match");
  });

  it("submits only the new password when both fields are valid and match", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ResetPasswordForm onSubmit={onSubmit} />);

    await user.type(newPasswordField(), "longenough1");
    await user.type(confirmField(), "longenough1{Enter}");
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledWith({ password: "longenough1" });
  });

  it("disables both fields and the submit button while loading", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onSubmit = vi.fn();
    render(<ResetPasswordForm onSubmit={onSubmit} loading />);

    expect(newPasswordField()).toBeDisabled();
    expect(confirmField()).toBeDisabled();
    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("heading").closest("form")).toHaveAttribute("aria-busy", "true");
    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("stays busy until an async onSubmit settles", async () => {
    const user = userEvent.setup();
    let resolve!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    render(<ResetPasswordForm onSubmit={onSubmit} />);

    await user.type(newPasswordField(), "longenough1");
    await user.type(confirmField(), "longenough1");
    await user.click(submitButton());
    expect(submitButton()).toBeDisabled();

    resolve();
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  // Bug: the form sets aria-busy={busy}, so React renders aria-busy="false" while idle.
  // components.md requires `aria-busy={loading || undefined}` so the attribute is omitted.
  // ResetPasswordForm.tsx:46
  it.fails("omits aria-busy on the form while idle", () => {
    render(<ResetPasswordForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading").closest("form")).not.toHaveAttribute("aria-busy");
  });
});
