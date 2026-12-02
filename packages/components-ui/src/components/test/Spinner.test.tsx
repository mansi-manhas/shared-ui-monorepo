import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Spinner } from "../Spinner";

describe("Spinner", () => {
  it("renders a status named Loading by default", () => {
    render(<Spinner />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });

  it("announces a custom label", () => {
    render(<Spinner label="Saving profile" />);
    expect(screen.getByRole("status", { name: "Saving profile" })).toBeInTheDocument();
  });

  it.each(["sm", "md", "lg", 48] as const)("renders with size %s", (size) => {
    render(<Spinner size={size} />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });

  it("passes extra props through to the root", () => {
    render(<Spinner data-testid="spinner" id="busy" />);
    expect(screen.getByRole("status")).toHaveAttribute("id", "busy");
  });
});
