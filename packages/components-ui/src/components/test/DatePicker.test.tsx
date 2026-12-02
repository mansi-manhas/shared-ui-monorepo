import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarField } from "../CalendarField";

// The warn-once guard is module state, so every test loads a fresh copy of DatePicker.
async function loadDatePicker() {
  vi.resetModules();
  const mod = await import("../DatePicker");
  return mod.DatePicker;
}

describe("DatePicker (deprecated)", () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
    vi.unstubAllEnvs();
  });

  it("renders a date input named by its label", async () => {
    const DatePicker = await loadDatePicker();
    render(<DatePicker label="Start date" />);
    expect(screen.getByLabelText("Start date")).toHaveAttribute("type", "date");
  });

  it("renders the same date input as CalendarField for the same props", async () => {
    const DatePicker = await loadDatePicker();
    const props = { label: "Start date", value: "2024-05-06", min: "2024-01-01", max: "2024-12-31" };

    const { unmount } = render(<DatePicker {...props} onChange={() => {}} />);
    const legacy = screen.getByLabelText("Start date") as HTMLInputElement;
    const legacyResult = {
      type: legacy.type,
      value: legacy.value,
      min: legacy.min,
      max: legacy.max,
      disabled: legacy.disabled,
    };
    unmount();

    render(<CalendarField {...props} onChange={() => {}} />);
    const current = screen.getByLabelText("Start date") as HTMLInputElement;
    expect({
      type: current.type,
      value: current.value,
      min: current.min,
      max: current.max,
      disabled: current.disabled,
    }).toEqual(legacyResult);
  });

  it("is disabled when disabled is set, like CalendarField", async () => {
    const DatePicker = await loadDatePicker();
    render(
      <>
        <DatePicker label="Legacy" disabled />
        <CalendarField label="Current" disabled />
      </>,
    );
    expect(screen.getByLabelText("Legacy")).toBeDisabled();
    expect(screen.getByLabelText("Current")).toBeDisabled();
  });

  it("calls onChange with the new ISO date string", async () => {
    const DatePicker = await loadDatePicker();
    const onChange = vi.fn();
    render(<DatePicker label="Start date" onChange={onChange} />);
    // user-event cannot type into native date inputs in jsdom; fireEvent.change is the only way to set one.
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2024-05-06" } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("2024-05-06");
  });

  it("lets a consumer id win over the generated one", async () => {
    const DatePicker = await loadDatePicker();
    render(<DatePicker label="Start date" id="start" />);
    expect(screen.getByLabelText("Start date")).toHaveAttribute("id", "start");
  });

  it("is reachable with Tab", async () => {
    const DatePicker = await loadDatePicker();
    const user = userEvent.setup();
    render(<DatePicker label="Start date" />);
    await user.tab();
    expect(screen.getByLabelText("Start date")).toHaveFocus();
  });

  it("sets displayName", async () => {
    const DatePicker = await loadDatePicker();
    expect(DatePicker.displayName).toBe("DatePicker");
  });

  it("warns about the deprecation exactly once across multiple renders", async () => {
    const DatePicker = await loadDatePicker();
    const { rerender, unmount } = render(<DatePicker label="First" value="" onChange={() => {}} />);
    rerender(<DatePicker label="First" value="2024-01-01" onChange={() => {}} />);
    unmount();
    render(
      <>
        <DatePicker label="Second" />
        <DatePicker label="Third" />
      </>,
    );

    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]![0]).toMatch(/`DatePicker` is deprecated/);
    expect(warn.mock.calls[0]![0]).toMatch(/CalendarField/);
  });

  it("does not warn in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const DatePicker = await loadDatePicker();
    render(<DatePicker label="Start date" />);
    expect(warn).not.toHaveBeenCalled();
  });
});
