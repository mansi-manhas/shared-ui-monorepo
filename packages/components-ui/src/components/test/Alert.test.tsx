import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Alert } from "../Alert";

describe("Alert", () => {
  it("renders an alert with its message", () => {
    render(<Alert>Changes saved</Alert>);
    expect(screen.getByRole("alert")).toHaveTextContent("Changes saved");
  });

  it.each(["info", "success", "warning", "error"] as const)("renders the %s variant", (variant) => {
    render(<Alert variant={variant}>Message</Alert>);
    expect(screen.getByRole("alert")).toHaveTextContent("Message");
  });

  it("renders the title when given", () => {
    render(<Alert title="Heads up">Body text</Alert>);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Heads up");
    expect(alert).toHaveTextContent("Body text");
  });

  it("has no dismiss button without onDismiss", () => {
    render(<Alert>Message</Alert>);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders a labelled dismiss button that calls onDismiss", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<Alert onDismiss={onDismiss}>Message</Alert>);
    await user.click(screen.getByRole("button", { name: "Dismiss alert" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  // Bug: onDismiss is typed `() => void`, but Alert.tsx:24 passes it straight to the IconButton's
  // onClick, so consumers receive the React click event as an undocumented argument.
  it.fails("calls onDismiss with no arguments", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<Alert onDismiss={onDismiss}>Message</Alert>);
    await user.click(screen.getByRole("button", { name: "Dismiss alert" }));
    expect(onDismiss).toHaveBeenCalledWith();
  });

  it("dismisses from the keyboard", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<Alert onDismiss={onDismiss}>Message</Alert>);
    await user.tab();
    expect(screen.getByRole("button", { name: "Dismiss alert" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });
});
