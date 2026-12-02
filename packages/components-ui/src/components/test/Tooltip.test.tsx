import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Tooltip } from "../Tooltip";

describe("Tooltip", () => {
  it("renders its trigger and names it with string content", () => {
    render(
      <Tooltip content="Copy link">
        <button>Copy</button>
      </Tooltip>,
    );
    expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("does not set the native title attribute on the trigger", () => {
    render(
      <Tooltip content="Copy link">
        <button>Copy</button>
      </Tooltip>,
    );
    expect(screen.getByRole("button")).not.toHaveAttribute("title");
  });

  it("shows the content on hover and hides it when the pointer leaves", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Copy link">
        <button>Copy</button>
      </Tooltip>,
    );
    await user.hover(screen.getByRole("button"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Copy link");
    await user.unhover(screen.getByRole("button"));
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("renders rich content", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content={<strong>Copied!</strong>}>
        <button>Copy</button>
      </Tooltip>,
    );
    await user.hover(screen.getByRole("button"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Copied!");
  });

  it("passes MUI tooltip props through and reports open and close", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(
      <Tooltip content="Copy link" placement="bottom" onOpen={onOpen} onClose={onClose}>
        <button>Copy</button>
      </Tooltip>,
    );
    await user.hover(screen.getByRole("button"));
    await screen.findByRole("tooltip");
    expect(onOpen).toHaveBeenCalledOnce();
    await user.unhover(screen.getByRole("button"));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("shows the content when the trigger receives keyboard focus", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Copy link">
        <button>Copy</button>
      </Tooltip>,
    );
    await user.tab();
    expect(screen.getByRole("button")).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Copy link");
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Copy link">
        <button>Copy</button>
      </Tooltip>,
    );
    await user.tab();
    await screen.findByRole("tooltip");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });
});
