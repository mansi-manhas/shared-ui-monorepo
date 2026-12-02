import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ForgotPasswordForm } from "../ForgotPasswordForm";

const emailField = () => screen.getByRole("textbox", { name: /^Email/ });
const submitButton = () => screen.getByRole("button", { name: "Send reset link" });

describe("ForgotPasswordForm", () => {
  it("renders a heading, an email field and a submit button", () => {
    render(<ForgotPasswordForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Reset your password" })).toBeInTheDocument();
    expect(emailField()).toHaveAttribute("type", "email");
    expect(emailField()).toBeRequired();
    expect(submitButton()).toHaveAttribute("type", "submit");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows errorMessage and successMessage as alerts", () => {
    render(<ForgotPasswordForm onSubmit={vi.fn()} errorMessage="Something went wrong" successMessage="Check your inbox" />);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent("Something went wrong");
    expect(alerts[1]).toHaveTextContent("Check your inbox");
  });

  it("blocks submit and shows an error when the email is empty", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ForgotPasswordForm onSubmit={onSubmit} />);

    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(emailField()).toHaveAttribute("aria-invalid", "true");
    expect(emailField()).toHaveAccessibleDescription("Email is required");
  });

  it("blocks submit when the email is malformed", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ForgotPasswordForm onSubmit={onSubmit} />);

    await user.type(emailField(), "not-an-email");
    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(emailField()).toHaveAccessibleDescription("Enter a valid email address");
  });

  it("submits the email and clears the field error once it is valid", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ForgotPasswordForm onSubmit={onSubmit} />);

    await user.click(submitButton());
    expect(emailField()).toHaveAttribute("aria-invalid", "true");

    await user.type(emailField(), "ada@example.com");
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledWith({ email: "ada@example.com" });
    expect(emailField()).toHaveAttribute("aria-invalid", "false");
    expect(emailField()).not.toHaveAttribute("aria-describedby");
  });

  it("submits with Enter from the email field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ForgotPasswordForm onSubmit={onSubmit} />);

    await user.tab();
    expect(emailField()).toHaveFocus();
    await user.keyboard("ada@example.com{Enter}");
    expect(onSubmit).toHaveBeenCalledWith({ email: "ada@example.com" });
  });

  it("disables the field and submit button while loading", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onSubmit = vi.fn();
    render(<ForgotPasswordForm onSubmit={onSubmit} loading />);

    expect(emailField()).toBeDisabled();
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
    render(<ForgotPasswordForm onSubmit={onSubmit} />);

    await user.type(emailField(), "ada@example.com");
    await user.click(submitButton());
    expect(submitButton()).toBeDisabled();
    expect(emailField()).toBeDisabled();

    resolve();
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(emailField()).toBeEnabled();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  // Bug: the form sets aria-busy={busy}, so React renders aria-busy="false" while idle.
  // components.md requires `aria-busy={loading || undefined}` so the attribute is omitted.
  // ForgotPasswordForm.tsx:41
  it.fails("omits aria-busy on the form while idle", () => {
    render(<ForgotPasswordForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading").closest("form")).not.toHaveAttribute("aria-busy");
  });
});
