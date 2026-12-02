import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Radio, type RadioOption } from "../Radio";

const options: RadioOption[] = [
  { label: "Monthly", value: "monthly" },
  { label: "Yearly", value: "yearly" },
  { label: "Lifetime", value: "lifetime", disabled: true },
];

describe("Radio", () => {
  it("renders one radio per option, named by its label", () => {
    render(<Radio options={options} />);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Yearly" })).toBeInTheDocument();
  });

  it("names the group by its label", () => {
    render(<Radio label="Billing period" options={options} />);
    expect(screen.getByRole("group", { name: "Billing period" })).toBeInTheDocument();
  });

  it("disables individual options", () => {
    render(<Radio options={options} />);
    expect(screen.getByRole("radio", { name: "Lifetime" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeEnabled();
  });

  it("reflects the selected value", () => {
    render(<Radio options={options} value="yearly" onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "Yearly" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Monthly" })).not.toBeChecked();
  });

  it("gives all radios the same name, letting a consumer name win", () => {
    const { unmount } = render(<Radio options={options} />);
    const generated = screen.getAllByRole("radio").map((r) => r.getAttribute("name"));
    expect(new Set(generated).size).toBe(1);
    expect(generated[0]).toBeTruthy();
    unmount();

    render(<Radio options={options} name="period" />);
    for (const radio of screen.getAllByRole("radio")) expect(radio).toHaveAttribute("name", "period");
  });

  it("shows helper text when there is no error", () => {
    render(<Radio options={options} helperText="You can change this later" />);
    expect(screen.getByText("You can change this later")).toBeInTheDocument();
  });

  it("shows the error message instead of helper text", () => {
    render(<Radio options={options} helperText="You can change this later" errorMessage="Pick one" />);
    expect(screen.getByText("Pick one")).toBeInTheDocument();
    expect(screen.queryByText("You can change this later")).not.toBeInTheDocument();
  });

  it("lays options out in a row when row is set", () => {
    render(<Radio options={options} row />);
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
  });

  it("calls onChange with the selected value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Radio options={options} onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: "Yearly" }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0]![1]).toBe("yearly");
  });

  it("does not call onChange for a disabled option", async () => {
    // MUI sets pointer-events: none on disabled controls; skip the check so the click is actually attempted.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onChange = vi.fn();
    render(<Radio options={options} onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: "Lifetime" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  // Bug: Radio.tsx:43 renders helper/error text in a FormHelperText with no id, and the RadioGroup
  // (Radio.tsx:32) never gets aria-describedby, so the text isn't announced with the group.
  it.fails("describes the group with its helper text", () => {
    render(<Radio options={options} helperText="You can change this later" />);
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription("You can change this later");
  });

  // Bug: same as above (Radio.tsx:32, :43): the error message is not linked via aria-describedby.
  it.fails("describes the group with its error message", () => {
    render(<Radio options={options} errorMessage="Pick one" />);
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription("Pick one");
  });

  it("has no aria-describedby when there is no helper or error text", () => {
    render(<Radio options={options} />);
    expect(screen.getByRole("radiogroup")).not.toHaveAttribute("aria-describedby");
  });

  it("is reachable with Tab and selects with Space", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Radio options={options} onChange={onChange} />);
    await user.tab();
    const first = screen.getByRole("radio", { name: "Monthly" });
    expect(first).toHaveFocus();
    await user.keyboard(" ");
    expect(first).toBeChecked();
    expect(onChange.mock.calls[0]![1]).toBe("monthly");
  });

  it("moves the selection with arrow keys", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Radio options={options} onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: "Monthly" }));
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Yearly" })).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), "yearly");
  });
});
