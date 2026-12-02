import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SocialLoginButtons } from "../SocialLoginButtons";

describe("SocialLoginButtons", () => {
  it("renders Google and GitHub buttons by default", () => {
    render(<SocialLoginButtons onSocialLogin={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with GitHub" })).toBeInTheDocument();
  });

  it("renders the given providers with default or custom labels", () => {
    render(
      <SocialLoginButtons
        onSocialLogin={vi.fn()}
        providers={[{ provider: "microsoft" }, { provider: "apple", label: "Sign in with Apple" }]}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Continue with Microsoft" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in with Apple" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).not.toBeInTheDocument();
  });

  it("calls onSocialLogin with the provider id when a button is clicked", async () => {
    const user = userEvent.setup();
    const onSocialLogin = vi.fn();
    render(<SocialLoginButtons onSocialLogin={onSocialLogin} />);

    await user.click(screen.getByRole("button", { name: "Continue with GitHub" }));
    expect(onSocialLogin).toHaveBeenCalledOnce();
    expect(onSocialLogin).toHaveBeenCalledWith("github");
  });

  it("does not submit a surrounding form", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <SocialLoginButtons onSocialLogin={vi.fn()} />
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("disables every button and does not call onSocialLogin when disabled", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onSocialLogin = vi.fn();
    render(<SocialLoginButtons onSocialLogin={onSocialLogin} disabled />);

    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(onSocialLogin).not.toHaveBeenCalled();
  });

  it("is reachable with Tab and activates with Enter and Space", async () => {
    const user = userEvent.setup();
    const onSocialLogin = vi.fn();
    render(<SocialLoginButtons onSocialLogin={onSocialLogin} />);

    await user.tab();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSocialLogin).toHaveBeenLastCalledWith("google");

    await user.tab();
    expect(screen.getByRole("button", { name: "Continue with GitHub" })).toHaveFocus();
    await user.keyboard(" ");
    expect(onSocialLogin).toHaveBeenLastCalledWith("github");
    expect(onSocialLogin).toHaveBeenCalledTimes(2);
  });
});
