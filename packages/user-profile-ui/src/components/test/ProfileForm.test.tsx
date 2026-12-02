import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { ProfileForm } from "../ProfileForm";

const baseUser = { name: "Jane Doe", email: "jane@example.com", phone: "555-0100" };

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("ProfileForm", () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    // jsdom does not implement object URLs; the form uses them for the avatar preview.
    URL.createObjectURL = vi.fn(() => "blob:avatar-preview");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    // Unmount first: the form revokes its blob preview on unmount, so the stub must
    // still be in place. Vitest runs this hook before the global cleanup in setup.ts.
    cleanup();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  });

  it("renders the fields prefilled from the user", () => {
    render(<ProfileForm user={baseUser} onSave={() => {}} />);
    expect(screen.getByRole("textbox", { name: /full name/i })).toHaveValue("Jane Doe");
    expect(screen.getByRole("textbox", { name: /email/i })).toHaveValue("jane@example.com");
    expect(screen.getByRole("textbox", { name: /phone/i })).toHaveValue("555-0100");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
    expect(screen.getByText("JD")).toBeInTheDocument();
  });

  it("starts the phone field empty when the user has no phone", () => {
    render(<ProfileForm user={{ name: "Jane Doe", email: "jane@example.com" }} onSave={() => {}} />);
    expect(screen.getByRole("textbox", { name: /phone/i })).toHaveValue("");
  });

  it("marks name and email as required", () => {
    render(<ProfileForm user={baseUser} onSave={() => {}} />);
    expect(screen.getByRole("textbox", { name: /full name/i })).toBeRequired();
    expect(screen.getByRole("textbox", { name: /email/i })).toBeRequired();
    expect(screen.getByRole("textbox", { name: /phone/i })).not.toBeRequired();
  });

  it("calls onSave with the edited values", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} />);

    const name = screen.getByRole("textbox", { name: /full name/i });
    await user.clear(name);
    await user.type(name, "Janet Roe");
    const email = screen.getByRole("textbox", { name: /email/i });
    await user.clear(email);
    await user.type(email, "janet@example.com");
    const phone = screen.getByRole("textbox", { name: /phone/i });
    await user.clear(phone);
    await user.type(phone, "555-0199");

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSave).toHaveBeenCalledOnce();
    expect(onSave).toHaveBeenCalledWith({
      name: "Janet Roe",
      email: "janet@example.com",
      phone: "555-0199",
      avatarFile: null,
    });
  });

  it("submits when Enter is pressed in a field", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} />);
    await user.click(screen.getByRole("textbox", { name: /phone/i }));
    await user.keyboard("{Enter}");
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("includes the selected avatar file and previews it", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} />);

    const file = new File(["avatar"], "avatar.png", { type: "image/png" });
    // The file input is wrapped by the "Change photo" label.
    await user.upload(screen.getByLabelText("Change photo"), file);

    expect(screen.getByRole("img", { name: "Jane Doe" })).toHaveAttribute("src", "blob:avatar-preview");

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ avatarFile: file }));
  });

  it("shows a required error and does not save when the name is blank", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} />);

    const name = screen.getByRole("textbox", { name: /full name/i });
    await user.clear(name);
    await user.type(name, "   ");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(name).toBeInvalid();
    expect(name).toHaveAccessibleDescription("Name is required");
  });

  it("shows an email error and does not save when the email is malformed", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} />);

    const email = screen.getByRole("textbox", { name: /email/i });
    await user.clear(email);
    await user.type(email, "not-an-email");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription("Enter a valid email address");
  });

  it("clears the errors once the fields are fixed and resubmitted", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} />);

    const name = screen.getByRole("textbox", { name: /full name/i });
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Name is required")).toBeInTheDocument();

    await user.type(name, "Jane Doe");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.queryByText("Name is required")).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("does not point aria-describedby at anything while there are no errors", () => {
    render(<ProfileForm user={baseUser} onSave={() => {}} />);
    for (const name of [/full name/i, /email/i, /phone/i]) {
      expect(screen.getByRole("textbox", { name })).not.toHaveAttribute("aria-describedby");
    }
  });

  it("points aria-describedby at the error text once validation fails", async () => {
    const user = userEvent.setup();
    render(<ProfileForm user={baseUser} onSave={() => {}} />);
    const name = screen.getByRole("textbox", { name: /full name/i });
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const describedBy = name.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent("Name is required");
  });

  it("disables the fields and buttons and marks itself busy while loading", () => {
    const { container } = render(<ProfileForm user={baseUser} onSave={() => {}} onCancel={() => {}} loading />);
    expect(screen.getByRole("textbox", { name: /full name/i })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: /email/i })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: /phone/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Change photo" })).toHaveAttribute("aria-disabled", "true");

    const save = screen.getByRole("button", { name: "Save changes" });
    expect(save).toBeDisabled();
    expect(save).toHaveAttribute("aria-busy", "true");
    // The form has no accessible name, so it has no role to query by.
    expect(container.querySelector("form")).toHaveAttribute("aria-busy", "true");
  });

  it("does not save while loading", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const onSave = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} loading />);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("stays busy until an async onSave settles, then re-enables", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const pending = deferred();
    const onSave = vi.fn(() => pending.promise);
    render(<ProfileForm user={baseUser} onSave={onSave} />);

    const save = screen.getByRole("button", { name: "Save changes" });
    await user.click(save);

    expect(save).toBeDisabled();
    expect(save).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("textbox", { name: /full name/i })).toBeDisabled();

    await user.click(save);
    expect(onSave).toHaveBeenCalledOnce();

    pending.resolve();
    await vi.waitFor(() => expect(save).toBeEnabled());
    expect(save).not.toHaveAttribute("aria-busy");
    expect(screen.getByRole("textbox", { name: /full name/i })).toBeEnabled();
  });

  // Bug: ProfileForm.tsx:73 sets `aria-busy={busy}` on the form, so an idle form
  // renders aria-busy="false". components.md requires `aria-busy={loading || undefined}`
  // so the attribute is omitted when not busy.
  it.fails("omits aria-busy on the form when it is not busy", () => {
    const { container } = render(<ProfileForm user={baseUser} onSave={() => {}} />);
    expect(container.querySelector("form")).not.toHaveAttribute("aria-busy");
  });

  it("does not render a Cancel button without onCancel", () => {
    render(<ProfileForm user={baseUser} onSave={() => {}} />);
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("calls onCancel without saving when Cancel is clicked", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} onCancel={onCancel} />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("does not call onCancel while loading", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const onCancel = vi.fn();
    render(<ProfileForm user={baseUser} onSave={() => {}} onCancel={onCancel} loading />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("activates Cancel and Save changes with the keyboard", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<ProfileForm user={baseUser} onSave={onSave} onCancel={onCancel} />);

    screen.getByRole("textbox", { name: /phone/i }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.keyboard(" ");
    expect(onCancel).toHaveBeenCalledOnce();

    await user.tab();
    expect(screen.getByRole("button", { name: "Save changes" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSave).toHaveBeenCalledOnce();
  });
});
