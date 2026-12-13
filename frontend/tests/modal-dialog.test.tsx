import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ModalDialog } from "@/components/ModalDialog";

describe("ModalDialog", () => {
  it("closes on Escape and keeps Tab focus trapped inside the dialog", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    render(
      <div>
        <button type="button">Outside trigger</button>
        <ModalDialog open onClose={onClose} titleId="dialog-title">
          <h2 id="dialog-title">Confirm action</h2>
          <button type="button">First inside</button>
          <button type="button">Second inside</button>
        </ModalDialog>
      </div>,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const first = screen.getByRole("button", { name: "First inside" });
    const second = screen.getByRole("button", { name: "Second inside" });

    expect(first).toHaveFocus();

    await user.tab();
    expect(second).toHaveFocus();

    await user.tab();
    expect(first).toHaveFocus();

    await user.tab({ shift: true });
    expect(second).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <ModalDialog open={false} onClose={vi.fn()} titleId="hidden-title">
        <h2 id="hidden-title">Hidden</h2>
      </ModalDialog>,
    );

    expect(container.firstChild).toBeNull();
  });

  it("moves focus onto the opener control only when toggled closed cleanly", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open modal
          </button>
          <ModalDialog
            open={open}
            onClose={() => setOpen(false)}
            titleId="harness-title"
          >
            <h2 id="harness-title">Dialog</h2>
            <button type="button" onClick={() => setOpen(false)}>
              Done
            </button>
          </ModalDialog>
        </div>
      );
    }

    const user = userEvent.setup();
    render(<Harness />);

    const openBtn = screen.getByRole("button", { name: "Open modal" });
    await user.click(openBtn);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(openBtn).toHaveFocus();
  });
});
