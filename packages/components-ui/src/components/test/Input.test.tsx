import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Input } from "../Input";

describe("Input", () => {
  it("renders a textbox named by its label", () => {
    render(<Input label="Email" />);
    expect(screen.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
  });

  it("shows helper text when there is no error", () => {
    render(<Input label="Email" helperText="We never share it" />);
    expect(screen.getByText("We never share it")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Email" })).not.toHaveAttribute("aria-invalid", "true");
  });

  it("shows the error message instead of helper text and marks the field invalid", () => {
    render(<Input label="Email" helperText="We never share it" errorMessage="Email is required" />);
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(screen.queryByText("We never share it")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveAttribute("aria-invalid", "true");
  });

  it("is disabled when disabled is set", () => {
    render(<Input label="Email" disabled />);
    expect(screen.getByRole("textbox", { name: "Email" })).toBeDisabled();
  });

  it("calls onChange as the user types", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Input label="Email" onChange={onChange} />);
    await user.type(screen.getByRole("textbox", { name: "Email" }), "ab");
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveValue("ab");
  });

  it("does not call onChange when disabled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Input label="Email" onChange={onChange} disabled />);
    await user.type(screen.getByRole("textbox", { name: "Email" }), "ab");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("describes the field with its helper text", () => {
    render(<Input label="Email" helperText="We never share it" />);
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).toHaveAccessibleDescription("We never share it");
    expect(input.getAttribute("aria-describedby")).toBe(`${input.id}-helper`);
  });

  it("describes the field with its error message", () => {
    render(<Input label="Email" errorMessage="Email is required" />);
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveAccessibleDescription("Email is required");
  });

  it("has no aria-describedby when there is no helper or error text", () => {
    render(<Input label="Email" />);
    expect(screen.getByRole("textbox", { name: "Email" })).not.toHaveAttribute("aria-describedby");
  });

  it("lets a consumer id win over the generated one", () => {
    render(<Input label="Email" id="email" helperText="Hint" />);
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).toHaveAttribute("id", "email");
    expect(input).toHaveAttribute("aria-describedby", "email-helper");
  });

  it("is reachable with Tab", async () => {
    const user = userEvent.setup();
    render(<Input label="Email" />);
    await user.tab();
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveFocus();
  });

  it("forwards its ref to the input element", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<Input label="Email" ref={ref} />);
    expect(ref.current).toBe(screen.getByRole("textbox", { name: "Email" }));
  });

  it("sets displayName", () => {
    expect(Input.displayName).toBe("Input");
  });
});
