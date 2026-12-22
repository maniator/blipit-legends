import * as React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { expectPseudoInset } from "@test/testHelpers";

import InstructionsModal from ".";

const openHelp = () => fireEvent.click(screen.getByTestId("instructions-help-button"));

describe("InstructionsModal", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    });
  });

  it("opens on the topic list and says so to the game", () => {
    const onOpenChange = vi.fn();
    render(<InstructionsModal onOpenChange={onOpenChange} />);
    expect(screen.queryByTestId("help-home")).not.toBeInTheDocument();
    openHelp();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    expect(screen.getByTestId("help-home")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  // No router here: a real link would throw, and in the app it would leave the game.
  it("moves between pages without leaving the game", () => {
    render(<InstructionsModal />);
    openHelp();
    fireEvent.click(screen.getByTestId("help-card-stats"));
    expect(screen.getByTestId("help-topic-stats")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("instructions-back-button"));
    expect(screen.getByTestId("help-home")).toBeInTheDocument();
  });

  it("reopens on the last page read", () => {
    render(<InstructionsModal />);
    openHelp();
    fireEvent.click(screen.getByTestId("help-card-stats"));
    fireEvent.click(screen.getByTestId("instructions-close-button"));
    openHelp();
    expect(screen.getByTestId("help-topic-stats")).toBeInTheDocument();
  });

  it("opens on the section it is given", () => {
    render(<InstructionsModal openAt={{ topicId: "manager-mode", sectionId: "questions" }} />);
    openHelp();
    expect(screen.getByRole("heading", { name: "What each question means" })).toHaveFocus();
  });

  it.each([
    ["Got it!", () => fireEvent.click(screen.getByRole("button", { name: /got it/i }))],
    ["Escape", () => screen.getByTestId<HTMLDialogElement>("instructions-modal").close()],
  ])("tells the game when it closes with %s", (_, closeIt) => {
    const onOpenChange = vi.fn();
    render(<InstructionsModal onOpenChange={onOpenChange} />);
    openHelp();
    React.act(closeIt);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("closes on a press outside, but not on a key press inside", () => {
    render(<InstructionsModal />);
    openHelp();
    const dialog = screen.getByTestId("instructions-modal");
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 300, 300);

    // Enter on a button reports a click at 0,0, which is "outside" by position alone.
    fireEvent.click(screen.getByTestId("help-card-stats"), { clientX: 0, clientY: 0 });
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
