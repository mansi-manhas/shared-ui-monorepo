import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarField } from "../CalendarField";

describe("CalendarField", () => {
  it("renders a date input named by its label", () => {
    render(<CalendarField label="Start date" />);
    const input = screen.getByLabelText("Start date");
    expect(input).toHaveAttribute("type", "date");
  });

  it("passes min and max through to the input", () => {
    render(<CalendarField label="Start date" min="2024-01-01" max="2024-12-31" />);
    const input = screen.getByLabelText("Start date");
    expect(input).toHaveAttribute("min", "2024-01-01");
    expect(input).toHaveAttribute("max", "2024-12-31");
  });

  it("shows the given value", () => {
    render(<CalendarField label="Start date" value="2024-05-06" onChange={() => {}} />);
    expect(screen.getByLabelText("Start date")).toHaveValue("2024-05-06");
  });

  it("shows helper text when there is no error", () => {
    render(<CalendarField label="Start date" helperText="Pick a weekday" />);
    expect(screen.getByText("Pick a weekday")).toBeInTheDocument();
    expect(screen.getByLabelText("Start date")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("shows the error message instead of helper text and marks the field invalid", () => {
    render(<CalendarField label="Start date" helperText="Pick a weekday" errorMessage="Date is required" />);
    expect(screen.getByText("Date is required")).toBeInTheDocument();
    expect(screen.queryByText("Pick a weekday")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Start date")).toHaveAttribute("aria-invalid", "true");
  });

  it("is disabled when disabled is set", () => {
    render(<CalendarField label="Start date" disabled />);
    expect(screen.getByLabelText("Start date")).toBeDisabled();
  });

  it("calls onChange with the new date in the event target", () => {
    const onChange = vi.fn();
    render(<CalendarField label="Start date" onChange={onChange} />);
    // user-event cannot type into native date inputs in jsdom; fireEvent.change is the only way to set one.
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2024-05-06" } });
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0]![0].target.value).toBe("2024-05-06");
  });

  it("describes the field with its helper text", () => {
    render(<CalendarField label="Start date" helperText="Pick a weekday" />);
    const input = screen.getByLabelText("Start date");
    expect(input).toHaveAccessibleDescription("Pick a weekday");
    expect(input.getAttribute("aria-describedby")).toBe(`${input.id}-helper`);
  });

  it("describes the field with its error message", () => {
    render(<CalendarField label="Start date" errorMessage="Date is required" />);
    expect(screen.getByLabelText("Start date")).toHaveAccessibleDescription("Date is required");
  });

  it("has no aria-describedby when there is no helper or error text", () => {
    render(<CalendarField label="Start date" />);
    expect(screen.getByLabelText("Start date")).not.toHaveAttribute("aria-describedby");
  });

  it("lets a consumer id win over the generated one", () => {
    render(<CalendarField label="Start date" id="start" helperText="Hint" />);
    const input = screen.getByLabelText("Start date");
    expect(input).toHaveAttribute("id", "start");
    expect(input).toHaveAttribute("aria-describedby", "start-helper");
  });

  it("is reachable with Tab", async () => {
    const user = userEvent.setup();
    render(<CalendarField label="Start date" />);
    await user.tab();
    expect(screen.getByLabelText("Start date")).toHaveFocus();
  });

  it("forwards its ref to the input element", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<CalendarField label="Start date" ref={ref} />);
    expect(ref.current).toBe(screen.getByLabelText("Start date"));
  });

  it("sets displayName", () => {
    expect(CalendarField.displayName).toBe("CalendarField");
  });
});
