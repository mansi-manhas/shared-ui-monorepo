import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Card } from "../Card";

describe("Card", () => {
  it("renders its children", () => {
    render(<Card>Card body</Card>);
    expect(screen.getByText("Card body")).toBeInTheDocument();
  });

  it("renders title and subtitle in the header", () => {
    render(
      <Card title="Billing" subtitle="Manage your plan">
        Body
      </Card>,
    );
    expect(screen.getByText("Billing")).toBeInTheDocument();
    expect(screen.getByText("Manage your plan")).toBeInTheDocument();
  });

  it("renders a header with only a subtitle", () => {
    render(<Card subtitle="Just a subtitle">Body</Card>);
    expect(screen.getByText("Just a subtitle")).toBeInTheDocument();
  });

  it("renders the header action alongside the title", () => {
    render(
      <Card title="Billing" headerAction={<button aria-label="Card options">...</button>}>
        Body
      </Card>,
    );
    expect(screen.getByRole("button", { name: "Card options" })).toBeInTheDocument();
  });

  it("does not render the header action without a title or subtitle", () => {
    render(<Card headerAction={<button aria-label="Card options">...</button>}>Body</Card>);
    expect(screen.queryByRole("button", { name: "Card options" })).not.toBeInTheDocument();
  });

  it("renders actions in the footer", () => {
    render(<Card actions={<button>Upgrade</button>}>Body</Card>);
    expect(screen.getByRole("button", { name: "Upgrade" })).toBeInTheDocument();
  });

  it("renders no buttons when no actions are given", () => {
    render(<Card title="Billing">Body</Card>);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("passes extra props to the root", () => {
    render(
      <Card id="billing-card" aria-label="Billing card" role="region">
        Body
      </Card>,
    );
    expect(screen.getByRole("region", { name: "Billing card" })).toHaveAttribute("id", "billing-card");
  });
});
