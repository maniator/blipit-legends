import * as React from "react";

import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ConfirmWindow from "./index";

const onGoAhead = vi.fn();
const onClose = vi.fn();

const open = () =>
  render(
    <ConfirmWindow title="Delete it?" goAhead="Delete" onGoAhead={onGoAhead} onClose={onClose}>
      This can’t be undone.
    </ConfirmWindow>,
  );

const tapGoAhead = () => fireEvent.click(screen.getByText("Delete"), { detail: 1 });

describe("ConfirmWindow", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["performance"] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("reads out its title and text, and starts on the way out, which comes first", () => {
    open();
    const dialog = screen.getByRole("alertdialog", { name: "Delete it?" });
    expect(dialog).toHaveAccessibleDescription("This can’t be undone.");
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Cancel",
      "Delete",
    ]);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("ignores the second tap of the finger that opened it", () => {
    open();
    tapGoAhead();
    expect(onGoAhead).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    tapGoAhead();
    expect(onGoAhead).toHaveBeenCalledOnce();
  });

  it("changes nothing on Escape or a tap beside it", () => {
    open();
    const dialog = screen.getByRole("alertdialog");
    const cancel = createEvent("cancel", dialog, { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(500);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByText("This can’t be undone."));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onGoAhead).not.toHaveBeenCalled();
  });
});
