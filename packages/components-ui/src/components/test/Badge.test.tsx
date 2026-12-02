import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "../Badge";

describe("Badge", () => {
  it("renders its children", () => {
    render(<Badge>New</Badge>);
    expect(screen.getByText("New")).toBeInTheDocument();
  });

  it.each(["default", "success", "warning", "error", "info"] as const)("renders the %s variant", (variant) => {
    render(<Badge variant={variant}>Status</Badge>);
    expect(screen.getByText("Status")).toBeInTheDocument();
  });

  it("passes HTML attributes through so it can be given an accessible role and name", () => {
    render(
      <Badge role="status" aria-label="3 unread messages" id="unread">
        3
      </Badge>,
    );
    const badge = screen.getByRole("status", { name: "3 unread messages" });
    expect(badge).toHaveAttribute("id", "unread");
    expect(badge).toHaveTextContent("3");
  });

  it("does not leak the internal variant prop to the DOM", () => {
    render(<Badge variant="error">Failed</Badge>);
    const badge = screen.getByText("Failed");
    expect(badge).not.toHaveAttribute("variant");
    expect(badge).not.toHaveAttribute("$variant");
  });
});
