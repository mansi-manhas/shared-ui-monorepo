import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select, type SelectOption } from "../Select";

const options: SelectOption[] = [
  { label: "Free", value: "free" },
  { label: "Pro", value: "pro" },
  { label: "Enterprise", value: "enterprise", disabled: true },
];

function getCombobox() {
  return screen.getByRole("combobox", { name: /Plan/ });
}

describe("Select", () => {
  it("renders a combobox named by its label", () => {
    render(<Select label="Plan" options={options} />);
    expect(getCombobox()).toBeInTheDocument();
  });

  it("lists every option when opened", async () => {
    const user = userEvent.setup();
    render(<Select label="Plan" options={options} />);
    await user.click(getCombobox());
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getAllByRole("option").map((o) => o.textContent)).toEqual(["Free", "Pro", "Enterprise"]);
    expect(within(listbox).getByRole("option", { name: "Enterprise" })).toHaveAttribute("aria-disabled", "true");
  });

  it("shows the selected option's label", () => {
    render(<Select label="Plan" options={options} value="pro" onChange={() => {}} />);
    expect(getCombobox()).toHaveTextContent("Pro");
  });

  it("shows the placeholder when nothing is selected and lists it as a disabled option", async () => {
    const user = userEvent.setup();
    render(<Select label="Plan" options={options} placeholder="Choose a plan" value="" onChange={() => {}} />);
    expect(getCombobox()).toHaveTextContent("Choose a plan");
    await user.click(getCombobox());
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByRole("option", { name: "Choose a plan" })).toHaveAttribute("aria-disabled", "true");
  });

  it("shows helper text when there is no error", () => {
    render(<Select label="Plan" options={options} helperText="You can upgrade later" />);
    expect(screen.getByText("You can upgrade later")).toBeInTheDocument();
    expect(getCombobox()).not.toHaveAttribute("aria-invalid", "true");
  });

  it("shows the error message instead of helper text", () => {
    // MUI's SelectInput puts aria-invalid on the hidden native input, not the combobox, so the
    // invalid state is checked through the visible message only.
    render(<Select label="Plan" options={options} helperText="You can upgrade later" errorMessage="Pick a plan" />);
    expect(screen.getByText("Pick a plan")).toBeInTheDocument();
    expect(screen.queryByText("You can upgrade later")).not.toBeInTheDocument();
  });

  it("is disabled when disabled is set", () => {
    render(<Select label="Plan" options={options} disabled />);
    expect(getCombobox()).toHaveAttribute("aria-disabled", "true");
  });

  it("calls onChange with the chosen value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select label="Plan" options={options} value="free" onChange={onChange} />);
    await user.click(getCombobox());
    await user.click(await screen.findByRole("option", { name: "Pro" }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0]![0].target.value).toBe("pro");
  });

  it("does not let the keyboard select a disabled option", async () => {
    // Disabled menu items are blocked from pointer clicks by CSS (pointer-events: none), which jsdom
    // doesn't enforce, so this checks the keyboard path instead.
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select label="Plan" options={options} value="pro" onChange={onChange} />);
    await user.click(getCombobox());
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    const selected = onChange.mock.calls.map((call) => call[0].target.value);
    expect(selected).not.toContain("enterprise");
  });

  it("does not open when disabled", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<Select label="Plan" options={options} disabled />);
    await user.click(getCombobox());
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("describes the field with its helper text", () => {
    render(<Select label="Plan" options={options} helperText="You can upgrade later" />);
    expect(getCombobox()).toHaveAccessibleDescription("You can upgrade later");
  });

  it("describes the field with its error message", () => {
    render(<Select label="Plan" options={options} errorMessage="Pick a plan" />);
    expect(getCombobox()).toHaveAccessibleDescription("Pick a plan");
  });

  it("has no aria-describedby when there is no helper or error text", () => {
    render(<Select label="Plan" options={options} />);
    expect(getCombobox()).not.toHaveAttribute("aria-describedby");
  });

  it("lets a consumer id win over the generated one", () => {
    render(<Select label="Plan" options={options} id="plan" />);
    expect(getCombobox()).toHaveAttribute("id", "plan");
  });

  it("is reachable with Tab, opens with Enter and selects with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select label="Plan" options={options} value="free" onChange={onChange} />);
    await user.tab();
    expect(getCombobox()).toHaveFocus();
    await user.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0]![0].target.value).toBe("pro");
  });

  it("opens with Space", async () => {
    const user = userEvent.setup();
    render(<Select label="Plan" options={options} />);
    await user.tab();
    await user.keyboard(" ");
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
  });

  it("closes the menu with Escape", async () => {
    const user = userEvent.setup();
    render(<Select label="Plan" options={options} />);
    await user.click(getCombobox());
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });

  it("exposes focus() on its ref, which focuses the combobox", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<Select label="Plan" options={options} value="pro" onChange={() => {}} ref={ref} />);
    act(() => ref.current!.focus());
    expect(getCombobox()).toHaveFocus();
  });

  // Bug: Select is typed forwardRef<HTMLInputElement> but passes the ref as TextField's inputRef
  // (Select.tsx:27). For `select` fields MUI fills inputRef with an imperative handle
  // ({ focus, node, value }), not a DOM element, so the ref's type is wrong for consumers.
  it.fails("forwards its ref to an input element", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<Select label="Plan" options={options} value="pro" onChange={() => {}} ref={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });

  it("sets displayName", () => {
    expect(Select.displayName).toBe("Select");
  });
});
