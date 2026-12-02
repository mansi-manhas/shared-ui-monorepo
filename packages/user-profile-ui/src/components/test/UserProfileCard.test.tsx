import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { UserProfileCard } from "../UserProfileCard";

const user = {
  name: "Jane Doe",
  email: "jane@example.com",
  phone: "555-0100",
  title: "Engineer",
};

describe("UserProfileCard", () => {
  it("shows the user's avatar initials and details", () => {
    render(<UserProfileCard user={user} />);
    expect(screen.getByText("JD")).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("Engineer")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
    expect(screen.getByText("555-0100")).toBeInTheDocument();
  });

  it("shows the avatar image when avatarUrl is given", () => {
    render(<UserProfileCard user={{ ...user, avatarUrl: "https://example.com/jane.png" }} />);
    expect(screen.getByRole("img", { name: "Jane Doe" })).toHaveAttribute(
      "src",
      "https://example.com/jane.png",
    );
  });

  it("announces the presence status when given", () => {
    render(<UserProfileCard user={user} status="away" />);
    expect(screen.getByRole("img", { name: "Status: away" })).toBeInTheDocument();
  });

  it("renders no status indicator when status is omitted", () => {
    render(<UserProfileCard user={user} />);
    expect(screen.queryByRole("img", { name: /status/i })).not.toBeInTheDocument();
  });

  it("renders the footer slot when provided", () => {
    render(<UserProfileCard user={user} footer={<button type="button">Message</button>} />);
    expect(screen.getByRole("button", { name: "Message" })).toBeInTheDocument();
  });

  it("forwards extra card props to the card root", () => {
    render(<UserProfileCard user={user} aria-label="Jane's profile" />);
    expect(screen.getByLabelText("Jane's profile")).toHaveTextContent("Jane Doe");
  });
});
