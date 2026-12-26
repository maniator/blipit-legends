import { HELP_CLOSE_MESSAGE } from "@feat/help/helpAddress";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { expectPseudoInset } from "@test/testHelpers";

import InstructionsModal from ".";

const openHelp = () => fireEvent.click(screen.getByTestId("instructions-help-button"));
const closeHelp = () => fireEvent.click(screen.getByTestId("instructions-close-button"));
const getFrame = () => screen.getByTestId<HTMLIFrameElement>("instructions-frame");

describe("InstructionsModal", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    });
  });

  it("loads the help only when it is opened, and says so to the game", () => {
    const onOpenChange = vi.fn();
    render(<InstructionsModal onOpenChange={onOpenChange} />);
    expect(screen.queryByTestId("instructions-frame")).not.toBeInTheDocument();
    openHelp();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    expect(getFrame()).toHaveAttribute("src", "/help/");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it("keeps the last page read for the next time", () => {
    render(<InstructionsModal />);
    openHelp();
    const frame = getFrame();
    closeHelp();
    openHelp();
    expect(getFrame()).toBe(frame);
  });

  it("opens on the address it is given, even after reading something else", () => {
    const { rerender } = render(<InstructionsModal />);
    openHelp();
    const frame = getFrame();
    closeHelp();
    rerender(<InstructionsModal openAt="/help/saves/#where" />);
    openHelp();
    expect(getFrame()).not.toBe(frame);
    expect(getFrame()).toHaveAttribute("src", "/help/saves/#where");
  });

  it("tells the game when it closes", () => {
    const onOpenChange = vi.fn();
    render(<InstructionsModal onOpenChange={onOpenChange} />);
    openHelp();
    closeHelp();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("closes when the help page asks, and for nobody else", () => {
    // Frames load nothing in unit tests, so stand in for the page inside.
    const source = {} as Window;
    vi.spyOn(HTMLIFrameElement.prototype, "contentWindow", "get").mockReturnValue(source);
    render(<InstructionsModal />);
    openHelp();
    fireEvent(window, new MessageEvent("message", { data: HELP_CLOSE_MESSAGE, source: window }));
    fireEvent(window, new MessageEvent("message", { data: "something else", source }));
    expect(HTMLDialogElement.prototype.close).not.toHaveBeenCalled();
    fireEvent(window, new MessageEvent("message", { data: HELP_CLOSE_MESSAGE, source }));
    expect(HTMLDialogElement.prototype.close).toHaveBeenCalledOnce();
  });

  it("closes on a press outside, but not inside", () => {
    render(<InstructionsModal />);
    openHelp();
    const dialog = screen.getByTestId("instructions-modal");
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 300, 300);
    fireEvent.click(dialog, { clientX: 200, clientY: 200 });
    expect(HTMLDialogElement.prototype.close).not.toHaveBeenCalled();
    fireEvent.click(dialog, { clientX: 0, clientY: 0 });
    expect(HTMLDialogElement.prototype.close).toHaveBeenCalled();
  });

  it("uses pseudo-element hit expansion for help and close icon buttons", () => {
    render(<InstructionsModal />);
    expectPseudoInset(screen.getByTestId("instructions-help-button"), 5);
    expectPseudoInset(screen.getByTestId("instructions-close-button"), 8);
  });
});
