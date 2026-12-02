import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignupForm } from "../SignupForm";

const nameField = () => screen.getByRole("textbox", { name: /^Full name/ });
const emailField = () => screen.getByRole("textbox", { name: /^Email/ });
const passwordField = () => screen.getByLabelText(/^Password/, { selector: "input" });
const confirmField = () => screen.getByLabelText(/^Confirm password/, { selector: "input" });
const termsCheckbox = () => screen.getByRole("checkbox", { name: /I agree to the Terms of Service/ });
const submitButton = () => screen.getByRole("button", { name: "Create account" });

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(nameField(), "Ada Lovelace");
  await user.type(emailField(), "ada@example.com");
  await user.type(passwordField(), "analytical1");
  await user.type(confirmField(), "analytical1");
}

describe("SignupForm", () => {
  it("renders a heading, all fields, the terms checkbox and a submit button", () => {
    render(<SignupForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Create an account" })).toBeInTheDocument();
    expect(nameField()).toBeRequired();
    expect(emailField()).toHaveAttribute("type", "email");
    expect(passwordField()).toHaveAttribute("type", "password");
    expect(passwordField()).toHaveAttribute("autocomplete", "new-password");
    expect(confirmField()).toHaveAttribute("type", "password");
    expect(termsCheckbox()).not.toBeChecked();
    expect(submitButton()).toHaveAttribute("type", "submit");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows errorMessage and successMessage as alerts", () => {
    render(<SignupForm onSubmit={vi.fn()} errorMessage="Email already in use" successMessage="Account created" />);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent("Email already in use");
    expect(alerts[1]).toHaveTextContent("Account created");
  });

  it("blocks submit and shows an error on every field when empty", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SignupForm onSubmit={onSubmit} />);

    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(nameField()).toHaveAccessibleDescription("Full name is required");
    expect(emailField()).toHaveAccessibleDescription("Email is required");
    expect(passwordField()).toHaveAccessibleDescription("Password is required");
    // Both passwords are empty, so they match.
    expect(confirmField()).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByText("You must agree to the terms to continue")).toBeInTheDocument();
  });

  it("treats a whitespace-only name as missing", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SignupForm onSubmit={onSubmit} requireTermsAgreement={false} />);

    await fillValidForm(user);
    await user.clear(nameField());
    await user.type(nameField(), "   ");
    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(nameField()).toHaveAccessibleDescription("Full name is required");
  });

  it("blocks submit for a malformed email, short password and mismatched confirmation", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SignupForm onSubmit={onSubmit} />);

    await user.type(nameField(), "Ada Lovelace");
    await user.type(emailField(), "ada at example.com");
    await user.type(passwordField(), "short");
    await user.type(confirmField(), "shorter");
    await user.click(termsCheckbox());
    await user.click(submitButton());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(nameField()).toHaveAttribute("aria-invalid", "false");
    expect(emailField()).toHaveAccessibleDescription("Enter a valid email address");
    expect(passwordField()).toHaveAccessibleDescription("Password must be at least 8 characters");
    expect(confirmField()).toHaveAccessibleDescription("Passwords do not match");
    expect(screen.queryByText("You must agree to the terms to continue")).not.toBeInTheDocument();
  });

  it("blocks submit until the terms are accepted", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SignupForm onSubmit={onSubmit} />);

    await fillValidForm(user);
    await user.click(submitButton());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("You must agree to the terms to continue")).toBeInTheDocument();

    await user.click(termsCheckbox());
    expect(termsCheckbox()).toBeChecked();
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(screen.queryByText("You must agree to the terms to continue")).not.toBeInTheDocument();
  });

  it("submits name, email and password (not the confirmation) when valid", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SignupForm onSubmit={onSubmit} />);

    await fillValidForm(user);
    await user.click(termsCheckbox());
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      password: "analytical1",
    });
  });

  it("toggles the terms checkbox with the keyboard", async () => {
    const user = userEvent.setup();
    render(<SignupForm onSubmit={vi.fn()} />);

    termsCheckbox().focus();
    await user.keyboard(" ");
    expect(termsCheckbox()).toBeChecked();
  });

  it("hides the terms checkbox and submits without it when requireTermsAgreement is false", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SignupForm onSubmit={onSubmit} requireTermsAgreement={false} />);

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await fillValidForm(user);
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("disables every field, the checkbox and submit while loading", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onSubmit = vi.fn();
    render(<SignupForm onSubmit={onSubmit} loading />);

    for (const field of [nameField(), emailField(), passwordField(), confirmField(), termsCheckbox()]) {
      expect(field).toBeDisabled();
    }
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
    render(<SignupForm onSubmit={onSubmit} requireTermsAgreement={false} />);

    await fillValidForm(user);
    await user.click(submitButton());
    expect(submitButton()).toBeDisabled();
    expect(nameField()).toBeDisabled();

    resolve();
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  // Bug: the terms error is rendered by components-ui's Checkbox as a FormHelperText with no id,
  // and the checkbox input gets no aria-describedby, so screen readers never announce why submit
  // was blocked. Root cause: packages/components-ui/src/components/Checkbox.tsx:20 and :24
  // (surfaced by SignupForm.tsx:121).
  it.fails("announces the terms error as the checkbox's description", async () => {
    const user = userEvent.setup();
    render(<SignupForm onSubmit={vi.fn()} />);

    await user.click(submitButton());
    expect(termsCheckbox()).toHaveAccessibleDescription("You must agree to the terms to continue");
  });

  // Bug: the form sets aria-busy={busy}, so React renders aria-busy="false" while idle.
  // components.md requires `aria-busy={loading || undefined}` so the attribute is omitted.
  // SignupForm.tsx:70
  it.fails("omits aria-busy on the form while idle", () => {
    render(<SignupForm onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading").closest("form")).not.toHaveAttribute("aria-busy");
  });
});
