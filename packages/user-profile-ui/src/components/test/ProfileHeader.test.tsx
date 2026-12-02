import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileHeader } from "../ProfileHeader";

describe("ProfileHeader", () => {
  it("shows the user's name as a heading", () => {
    render(<ProfileHeader user={{ name: "Jane Doe" }} />);
    expect(screen.getByRole("heading", { name: "Jane Doe" })).toBeInTheDocument();
    expect(screen.getByText("JD")).toBeInTheDocument();
  });

  it("shows the title and bio when provided", () => {
    render(<ProfileHeader user={{ name: "Jane Doe", title: "Engineer", bio: "Builds UI libraries." }} />);
    expect(screen.getByText("Engineer")).toBeInTheDocument();
    expect(screen.getByText("Builds UI libraries.")).toBeInTheDocument();
  });

  it("shows the avatar image when avatarUrl is given", () => {
    render(<ProfileHeader user={{ name: "Jane Doe", avatarUrl: "https://example.com/jane.png" }} />);
    expect(screen.getByRole("img", { name: "Jane Doe" })).toHaveAttribute(
      "src",
      "https://example.com/jane.png",
    );
  });

  it("announces the presence status when given", () => {
    render(<ProfileHeader user={{ name: "Jane Doe" }} status="online" />);
    expect(screen.getByRole("img", { name: "Status: online" })).toBeInTheDocument();
  });

  it("hides the edit button when onEdit is not provided", () => {
    render(<ProfileHeader user={{ name: "Jane Doe" }} />);
    expect(screen.queryByRole("button", { name: "Edit profile" })).not.toBeInTheDocument();
  });

  it("calls onEdit when the edit button is clicked", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<ProfileHeader user={{ name: "Jane Doe" }} onEdit={onEdit} />);
    await user.click(screen.getByRole("button", { name: "Edit profile" }));
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it.each(["{Enter}", " "])("calls onEdit when the edit button is activated with %j", async (key) => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<ProfileHeader user={{ name: "Jane Doe" }} onEdit={onEdit} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Edit profile" })).toHaveFocus();
    await user.keyboard(key);
    expect(onEdit).toHaveBeenCalledOnce();
  });
});
