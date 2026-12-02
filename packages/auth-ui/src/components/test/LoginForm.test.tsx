import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "../LoginForm";

const emailField = () => screen.getByRole("textbox", { name: /^Email/ });
const passwordField = () => screen.getByLabelText(/^Password/, { selector: "input" });
const submitButton = () => screen.getByRole("button", { name: "Log in" });

describe("LoginForm", () => {
  it("renders a heading, email and password fields and a submit button", () => {
    render(<LoginForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
    expect(emailField()).toHaveAttribute("type", "email");
    expect(emailField()).toBeRequired();
    expect(passwordField()).toHaveAttribute("type", "password");
    expect(passwordField()).toBeRequired();
    expect(submitButton()).toHaveAttribute("type", "submit");
  });

  it("hides the forgot-password link and social buttons when their callbacks are absent", () => {
    render(<LoginForm onSubmit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Forgot password?" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Continue with/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows errorMessage and successMessage as alerts", () => {
    render(<LoginForm onSubmit={vi.fn()} errorMessage="Invalid credentials" successMessage="Welcome back" />);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent("Invalid credentials");
    expect(alerts[1]).toHaveTextContent("Welcome back");
  });

  it("blocks submit and shows errors on both fields when empty", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} />);

    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(emailField()).toHaveAttribute("aria-invalid", "true");
    expect(emailField()).toHaveAccessibleDescription("Email is required");
    expect(passwordField()).toHaveAttribute("aria-invalid", "true");
    expect(passwordField()).toHaveAccessibleDescription("Password is required");
  });

  it("blocks submit for a malformed email or a short password", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} />);

    await user.type(emailField(), "ada@example");
    await user.type(passwordField(), "1234567");
    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(emailField()).toHaveAccessibleDescription("Enter a valid email address");
    expect(passwordField()).toHaveAccessibleDescription("Password must be at least 8 characters");
  });

  it("submits the entered credentials when valid", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} />);

    await user.type(emailField(), "ada@example.com");
    await user.type(passwordField(), "correcthorse{Enter}");
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ email: "ada@example.com", password: "correcthorse" }),
    );
    expect(emailField()).toHaveAttribute("aria-invalid", "false");
    expect(passwordField()).toHaveAttribute("aria-invalid", "false");
  });

  // Bug: LoginFormData exposes `rememberMe: boolean`, but the form renders no control for it and
  // always submits `rememberMe: true`, so a user can never opt out. LoginForm.tsx:58
  it.fails("lets the user opt out of being remembered", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} />);

    const rememberMe = screen.getByRole("checkbox", { name: /remember me/i });
    if (rememberMe instanceof HTMLInputElement && rememberMe.checked) await user.click(rememberMe);
    await user.type(emailField(), "ada@example.com");
    await user.type(passwordField(), "correcthorse{Enter}");
    expect(onSubmit).toHaveBeenCalledWith({ email: "ada@example.com", password: "correcthorse", rememberMe: false });
  });

  it("calls onForgotPassword without submitting the form", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onForgotPassword = vi.fn();
    render(<LoginForm onSubmit={onSubmit} onForgotPassword={onForgotPassword} />);

    await user.click(screen.getByRole("button", { name: "Forgot password?" }));
    expect(onForgotPassword).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(emailField()).toHaveAttribute("aria-invalid", "false");
  });

  it("activates the forgot-password link with the keyboard", async () => {
    const user = userEvent.setup();
    const onForgotPassword = vi.fn();
    render(<LoginForm onSubmit={vi.fn()} onForgotPassword={onForgotPassword} />);

    screen.getByRole("button", { name: "Forgot password?" }).focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onForgotPassword).toHaveBeenCalledTimes(2);
  });

  it("moves focus through email, password, the reveal toggle and submit with Tab", async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} />);

    await user.tab();
    expect(emailField()).toHaveFocus();
    await user.tab();
    expect(passwordField()).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Show password" })).toHaveFocus();
    await user.tab();
    expect(submitButton()).toHaveFocus();
  });

  it("renders social buttons and passes the provider to onSocialLogin", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onSocialLogin = vi.fn();
    render(
      <LoginForm onSubmit={onSubmit} onSocialLogin={onSocialLogin} socialProviders={[{ provider: "microsoft" }]} />,
    );

    expect(screen.getAllByRole("button", { name: /^Continue with/ })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Continue with Microsoft" }));
    expect(onSocialLogin).toHaveBeenCalledWith("microsoft");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("disables fields, submit and social buttons while loading", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onSubmit = vi.fn();
    const onSocialLogin = vi.fn();
    render(<LoginForm onSubmit={onSubmit} onSocialLogin={onSocialLogin} loading />);

    expect(emailField()).toBeDisabled();
    expect(passwordField()).toBeDisabled();
    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("heading").closest("form")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeDisabled();

    await user.click(submitButton());
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onSocialLogin).not.toHaveBeenCalled();
  });

  it("stays busy until an async onSubmit settles", async () => {
    const user = userEvent.setup();
    let resolve!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    render(<LoginForm onSubmit={onSubmit} />);

    await user.type(emailField(), "ada@example.com");
    await user.type(passwordField(), "correcthorse");
    await user.click(submitButton());
    expect(submitButton()).toBeDisabled();
    expect(emailField()).toBeDisabled();

    resolve();
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  // Bug: the form sets aria-busy={busy}, so React renders aria-busy="false" while idle.
  // components.md requires `aria-busy={loading || undefined}` so the attribute is omitted.
  // LoginForm.tsx:65
  it.fails("omits aria-busy on the form while idle", () => {
    render(<LoginForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading").closest("form")).not.toHaveAttribute("aria-busy");
  });
});
