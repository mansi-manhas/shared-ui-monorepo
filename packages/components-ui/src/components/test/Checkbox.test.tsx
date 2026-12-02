import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Checkbox } from "../Checkbox";

describe("Checkbox", () => {
  it("renders a checkbox named by its label", () => {
    render(<Checkbox label="Accept terms" />);
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).not.toBeChecked();
  });

  it("reflects the checked prop", () => {
    render(<Checkbox label="Accept terms" checked onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).toBeChecked();
  });

  it("shows helper text when there is no error", () => {
    render(<Checkbox label="Accept terms" helperText="Required to continue" />);
    expect(screen.getByText("Required to continue")).toBeInTheDocument();
  });

  it("shows the error message instead of helper text", () => {
    render(<Checkbox label="Accept terms" helperText="Required to continue" errorMessage="You must accept" />);
    expect(screen.getByText("You must accept")).toBeInTheDocument();
    expect(screen.queryByText("Required to continue")).not.toBeInTheDocument();
  });

  it("is disabled when disabled is set", () => {
    render(<Checkbox label="Accept terms" disabled />);
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).toBeDisabled();
  });

  it("calls onChange with the new checked state when clicked", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Checkbox label="Accept terms" onChange={onChange} />);
    await user.click(screen.getByRole("checkbox", { name: "Accept terms" }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0]![1]).toBe(true);
  });

  it("toggles when its label is clicked", async () => {
    const user = userEvent.setup();
    render(<Checkbox label="Accept terms" />);
    await user.click(screen.getByText("Accept terms"));
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).toBeChecked();
  });

  it("does not call onChange when disabled", async () => {
    // MUI sets pointer-events: none on disabled controls; skip the check so the click is actually attempted.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onChange = vi.fn();
    render(<Checkbox label="Accept terms" onChange={onChange} disabled />);
    await user.click(screen.getByRole("checkbox", { name: "Accept terms" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  // Bug: Checkbox.tsx:20-27 renders the helper/error text in a FormHelperText with no id and never
  // sets aria-describedby on the checkbox, so screen readers don't announce it.
  it.fails("describes the checkbox with its helper text", () => {
    render(<Checkbox label="Accept terms" helperText="Required to continue" />);
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).toHaveAccessibleDescription(
      "Required to continue",
    );
  });

  // Bug: same as above (Checkbox.tsx:20-27): the error message is not linked via aria-describedby.
  it.fails("describes the checkbox with its error message", () => {
    render(<Checkbox label="Accept terms" errorMessage="You must accept" />);
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).toHaveAccessibleDescription("You must accept");
  });

  it("has no aria-describedby when there is no helper or error text", () => {
    render(<Checkbox label="Accept terms" />);
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).not.toHaveAttribute("aria-describedby");
  });

  it("lets a consumer id win over the generated one", () => {
    render(<Checkbox label="Accept terms" id="terms" />);
    expect(screen.getByRole("checkbox", { name: "Accept terms" })).toHaveAttribute("id", "terms");
  });

  it("is reachable with Tab and toggles with Space", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Checkbox label="Accept terms" onChange={onChange} />);
    await user.tab();
    const checkbox = screen.getByRole("checkbox", { name: "Accept terms" });
    expect(checkbox).toHaveFocus();
    await user.keyboard(" ");
    expect(checkbox).toBeChecked();
    expect(onChange.mock.calls[0]![1]).toBe(true);
  });

  it("forwards its ref to the checkbox root element", () => {
    const ref = React.createRef<HTMLButtonElement>();
    render(<Checkbox label="Accept terms" ref={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLElement);
    expect(ref.current).toContainElement(screen.getByRole("checkbox", { name: "Accept terms" }));
  });

  it("sets displayName", () => {
    expect(Checkbox.displayName).toBe("Checkbox");
  });
});
