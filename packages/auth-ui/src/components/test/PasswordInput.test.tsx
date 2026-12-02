import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PasswordInput } from "../PasswordInput";

function getPasswordField(name: RegExp = /^Password/) {
  return screen.getByLabelText(name, { selector: "input" }) as HTMLInputElement;
}

describe("PasswordInput", () => {
  it("renders a masked field labelled Password by default", () => {
    render(<PasswordInput />);
    const input = getPasswordField();
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("button", { name: "Show password" })).toBeInTheDocument();
  });

  it("uses a custom label", () => {
    render(<PasswordInput label="New password" />);
    expect(getPasswordField(/^New password/)).toBeInTheDocument();
  });

  it("lets the consumer override autoComplete", () => {
    render(<PasswordInput autoComplete="new-password" />);
    expect(getPasswordField()).toHaveAttribute("autocomplete", "new-password");
  });

  it("reveals and hides the password when the toggle is clicked", async () => {
    const user = userEvent.setup();
    render(<PasswordInput />);
    const input = getPasswordField();

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("labels the toggle with the next action and reflects state with aria-pressed", async () => {
    const user = userEvent.setup();
    render(<PasswordInput />);
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.click(toggle);
    expect(toggle).toHaveAccessibleName("Hide password");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles visibility with the keyboard", async () => {
    const user = userEvent.setup();
    render(<PasswordInput />);
    const input = getPasswordField();

    await user.tab();
    expect(input).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Show password" })).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(input).toHaveAttribute("type", "text");
    await user.keyboard(" ");
    expect(input).toHaveAttribute("type", "password");
  });

  it("passes typed text to onChange", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PasswordInput onChange={onChange} />);
    await user.type(getPasswordField(), "secret");
    expect(onChange).toHaveBeenCalledTimes(6);
    expect(getPasswordField()).toHaveValue("secret");
  });

  it("shows errorMessage instead of helperText and links it with aria-describedby", () => {
    const { rerender } = render(<PasswordInput helperText="At least 8 characters" />);
    const input = getPasswordField();
    const helper = screen.getByText("At least 8 characters");
    expect(input).toHaveAttribute("aria-describedby", helper.id);
    expect(input).toHaveAccessibleDescription("At least 8 characters");
    expect(input).toHaveAttribute("aria-invalid", "false");

    rerender(<PasswordInput helperText="At least 8 characters" errorMessage="Password is required" />);
    expect(screen.queryByText("At least 8 characters")).not.toBeInTheDocument();
    expect(input).toHaveAccessibleDescription("Password is required");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("omits aria-describedby when there is no helper or error text", () => {
    render(<PasswordInput />);
    expect(getPasswordField()).not.toHaveAttribute("aria-describedby");
  });

  it("uses a consumer-supplied id over the generated one", () => {
    render(<PasswordInput id="pw" helperText="Hint" />);
    const input = getPasswordField();
    expect(input).toHaveAttribute("id", "pw");
    expect(input).toHaveAttribute("aria-describedby", "pw-helper");
  });

  it("disables the field when disabled", () => {
    render(<PasswordInput disabled />);
    expect(getPasswordField()).toBeDisabled();
  });

  it("forwards the ref to the input element and sets displayName", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<PasswordInput ref={ref} />);
    expect(ref.current).toBe(getPasswordField());
    expect(PasswordInput.displayName).toBe("PasswordInput");
  });
});
