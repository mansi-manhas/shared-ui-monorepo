import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Modal } from "../Modal";

describe("Modal", () => {
  it("renders a dialog with its title and content when open", async () => {
    render(
      <Modal open onClose={() => {}} title="Delete project">
        This cannot be undone.
      </Modal>,
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Delete project");
    expect(dialog).toHaveTextContent("This cannot be undone.");
  });

  it("links the dialog to its title with aria-labelledby", async () => {
    render(
      <Modal open onClose={() => {}} title="Delete project">
        Body
      </Modal>,
    );
    const dialog = await screen.findByRole("dialog");
    const titleEl = document.getElementById(dialog.getAttribute("aria-labelledby") ?? "");
    expect(titleEl).toHaveTextContent(/^Delete project/);
  });

  // Bug: the close IconButton is rendered inside DialogTitle (Modal.tsx:40-46), so the element that
  // aria-labelledby points at also contains the button's "✕" glyph and the dialog's accessible name
  // is "Delete project ✕" instead of "Delete project".
  it.fails("names the dialog by its title alone", async () => {
    render(
      <Modal open onClose={() => {}} title="Delete project">
        Body
      </Modal>,
    );
    expect(await screen.findByRole("dialog")).toHaveAccessibleName("Delete project");
  });

  it("renders nothing when closed", () => {
    render(
      <Modal open={false} onClose={() => {}} title="Delete project">
        Body
      </Modal>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders actions in the footer", async () => {
    render(
      <Modal open onClose={() => {}} title="Delete project" actions={<button>Delete</button>}>
        Body
      </Modal>,
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toContainElement(screen.getByRole("button", { name: "Delete" }));
  });

  it("shows a labelled close button by default", async () => {
    render(
      <Modal open onClose={() => {}} title="Delete project">
        Body
      </Modal>,
    );
    expect(await screen.findByRole("button", { name: "Close dialog" })).toBeInTheDocument();
  });

  it("hides the close button when showCloseButton is false", async () => {
    render(
      <Modal open onClose={() => {}} title="Delete project" showCloseButton={false}>
        Body
      </Modal>,
    );
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Close dialog" })).not.toBeInTheDocument();
  });

  it("has no accessible name when there is no title", async () => {
    // MUI's Dialog generates its own aria-labelledby id when none is passed, so the attribute exists;
    // what matters to users is that it doesn't resolve to any title text.
    render(
      <Modal open onClose={() => {}}>
        Body
      </Modal>,
    );
    expect(await screen.findByRole("dialog")).toHaveAccessibleName("");
  });

  // Bug: showCloseButton is documented as "Defaults to true", but the close button is rendered inside
  // the title (Modal.tsx:39-47), so a Modal without a title never shows it.
  it.fails("shows the close button by default even without a title", async () => {
    render(
      <Modal open onClose={() => {}}>
        Body
      </Modal>,
    );
    await screen.findByRole("dialog");
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeInTheDocument();
  });

  it("calls onClose when the close button is pressed", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Delete project">
        Body
      </Modal>,
    );
    await user.click(await screen.findByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // Bug: onClose is typed `() => void`, but Modal.tsx:43 passes it straight to the IconButton's onClick
  // (and Modal.tsx:33 to MUI's Dialog), so consumers receive a React event (plus a reason string from
  // the Dialog) as undocumented arguments.
  it.fails("calls onClose with no arguments", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Delete project">
        Body
      </Modal>,
    );
    await user.click(await screen.findByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledWith();
  });

  it("calls onClose when Escape is pressed", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Delete project">
        Body
      </Modal>,
    );
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("moves focus into the dialog and reaches the close button with Tab", async () => {
    const user = userEvent.setup();
    render(
      <Modal open onClose={() => {}} title="Delete project">
        Body
      </Modal>,
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog.parentElement).toContainElement(document.activeElement as HTMLElement);
    await user.tab();
    expect(screen.getByRole("button", { name: "Close dialog" })).toHaveFocus();
  });

  it("closes from the keyboard with Enter on the close button", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Delete project">
        Body
      </Modal>,
    );
    await screen.findByRole("dialog");
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onClose).toHaveBeenCalledOnce();
  });
});
