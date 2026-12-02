import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Tabs, type TabItem } from "../Tabs";

const items: TabItem[] = [
  { label: "Overview", value: "overview" },
  { label: "Activity", value: "activity" },
  { label: "Archived", value: "archived", disabled: true },
];

describe("Tabs", () => {
  it("renders a tablist with a default accessible name and one tab per item", () => {
    render(<Tabs items={items} value="overview" onChange={() => {}} />);

    const tablist = screen.getByRole("tablist", { name: "Tabs" });
    expect(tablist).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(3);
  });

  it("uses a consumer-supplied aria-label", () => {
    render(<Tabs items={items} value="overview" onChange={() => {}} aria-label="Project sections" />);
    expect(screen.getByRole("tablist", { name: "Project sections" })).toBeInTheDocument();
  });

  it("marks the tab matching `value` as selected", () => {
    const { rerender } = render(<Tabs items={items} value="overview" onChange={() => {}} />);
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute("aria-selected", "false");

    rerender(<Tabs items={items} value="activity" onChange={() => {}} />);
    expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute("aria-selected", "true");
  });

  it("renders an item's icon inside its tab", () => {
    render(
      <Tabs
        items={[{ label: "Starred", value: "starred", icon: <span aria-hidden="true">*</span> }]}
        value="starred"
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole("tab", { name: "Starred" })).toContainElement(screen.getByText("*"));
  });

  it("calls onChange with the clicked tab's value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Tabs items={items} value="overview" onChange={onChange} />);

    await user.click(screen.getByRole("tab", { name: "Activity" }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledWith("activity");
  });

  it("does not call onChange when the already-selected tab is clicked", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Tabs items={items} value="overview" onChange={onChange} />);

    await user.click(screen.getByRole("tab", { name: "Overview" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables a disabled tab and does not call onChange for it", async () => {
    // Disabled tabs get `pointer-events: none`; skip user-event's guard so the click is attempted.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onChange = vi.fn();
    render(<Tabs items={items} value="overview" onChange={onChange} />);

    const archived = screen.getByRole("tab", { name: "Archived" });
    expect(archived).toBeDisabled();
    await user.click(archived);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("is reachable with Tab and selects another tab with Enter or Space", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Tabs items={items} value="overview" onChange={onChange} />);

    await user.tab();
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Activity" })).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("activity");

    onChange.mockClear();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith("activity");
  });
});
