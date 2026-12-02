import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { UserDetails } from "../UserDetails";

describe("UserDetails", () => {
  it("shows the user's name and email", () => {
    render(<UserDetails user={{ name: "Jane Doe", email: "jane@example.com" }} />);
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("Email")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
  });

  it("shows the title and phone when provided", () => {
    render(
      <UserDetails
        user={{ name: "Jane Doe", email: "jane@example.com", title: "Engineer", phone: "555-0100" }}
      />,
    );
    expect(screen.getByText("Engineer")).toBeInTheDocument();
    expect(screen.getByText("Phone")).toBeInTheDocument();
    expect(screen.getByText("555-0100")).toBeInTheDocument();
  });

  it("omits the phone row and title when they are not provided", () => {
    render(<UserDetails user={{ name: "Jane Doe", email: "jane@example.com" }} />);
    expect(screen.queryByText("Phone")).not.toBeInTheDocument();
    expect(screen.queryByText("Engineer")).not.toBeInTheDocument();
  });

  it("omits the phone row when phone is an empty string", () => {
    render(<UserDetails user={{ name: "Jane Doe", email: "jane@example.com", phone: "" }} />);
    expect(screen.queryByText("Phone")).not.toBeInTheDocument();
  });
});
