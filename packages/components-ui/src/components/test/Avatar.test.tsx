import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Avatar } from "../Avatar";

describe("Avatar", () => {
  it("shows initials of the first and last name when there is no image", () => {
    render(<Avatar name="ada byron lovelace" />);
    expect(screen.getByText("AL")).toBeInTheDocument();
  });

  it("shows a single initial for a one-word name", () => {
    render(<Avatar name="  grace  " />);
    expect(screen.getByText("G")).toBeInTheDocument();
  });

  it("prefers children over derived initials", () => {
    render(<Avatar name="Ada Lovelace">?</Avatar>);
    expect(screen.getByText("?")).toBeInTheDocument();
    expect(screen.queryByText("AL")).not.toBeInTheDocument();
  });

  it("renders an image named by the person's name when src is given", () => {
    render(<Avatar name="Ada Lovelace" src="/ada.png" />);
    const img = screen.getByRole("img", { name: "Ada Lovelace" });
    expect(img).toHaveAttribute("src", "/ada.png");
  });

  it("lets an explicit alt win over the name", () => {
    render(<Avatar name="Ada Lovelace" alt="Profile photo" src="/ada.png" />);
    expect(screen.getByRole("img", { name: "Profile photo" })).toBeInTheDocument();
  });

  it.each(["sm", "md", "lg", 72] as const)("renders with size %s", (size) => {
    render(<Avatar name="Ada Lovelace" size={size} />);
    expect(screen.getByText("AL")).toBeInTheDocument();
  });
});
