import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { UserAvatar } from "../UserAvatar";

describe("UserAvatar", () => {
  it("shows the user's initials when there is no image", () => {
    render(<UserAvatar name="Jane Doe" />);
    expect(screen.getByText("JD")).toBeInTheDocument();
  });

  it("shows the image named by the user's name when src is given", () => {
    render(<UserAvatar name="Jane Doe" src="https://example.com/jane.png" />);
    const img = screen.getByRole("img", { name: "Jane Doe" });
    expect(img).toHaveAttribute("src", "https://example.com/jane.png");
  });

  it("lets a consumer alt override the name-derived alt text", () => {
    render(<UserAvatar name="Jane Doe" alt="Profile photo" src="https://example.com/jane.png" />);
    expect(screen.getByRole("img", { name: "Profile photo" })).toBeInTheDocument();
  });

  it.each(["online", "away", "offline"] as const)("announces the %s presence status", (status) => {
    render(<UserAvatar name="Jane Doe" status={status} />);
    expect(screen.getByRole("img", { name: `Status: ${status}` })).toBeInTheDocument();
  });

  it("renders no status indicator when status is omitted", () => {
    render(<UserAvatar name="Jane Doe" />);
    expect(screen.queryByRole("img", { name: /status/i })).not.toBeInTheDocument();
  });

  it("forwards extra props to the avatar", () => {
    render(<UserAvatar name="Jane Doe" aria-label="Jane's avatar" />);
    expect(screen.getByLabelText("Jane's avatar")).toHaveTextContent("JD");
  });
});
