import * as React from "react";

/** A second tap of the finger that opened the window must not answer it. */
const DOUBLE_TAP_MS = 400;

/**
 * What every window with a question does, for its `Window`: it opens on top of everything, starts
 * with the focus on `focusRef`, and gives the focus back when it goes. Escape and a tap beside it
 * close it and change nothing. The rules are in docs/windows-and-buttons.md.
 */
export function useQuestionWindow(onClose: () => void) {
  const windowRef = React.useRef<HTMLDialogElement>(null);
  const focusRef = React.useRef<HTMLButtonElement>(null);
  const openedAt = React.useRef(0);

  React.useLayoutEffect(() => {
    const dialog = windowRef.current;
    dialog?.showModal();
    openedAt.current = performance.now();
    focusRef.current?.focus();
    // Closing it, rather than only removing it, gives focus back.
    return () => dialog?.close();
  }, []);

  const windowProps = {
    ref: windowRef,
    onCancel: (e: React.SyntheticEvent) => {
      e.preventDefault();
      onClose();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      // Escape belongs to this window alone, not to what is behind it.
      if (e.key === "Escape") e.stopPropagation();
    },
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      const isBeside = e.target === e.currentTarget;
      if (isBeside && performance.now() - openedAt.current > DOUBLE_TAP_MS) onClose();
    },
  };

  /** For the buttons that go ahead: does nothing for the tap that opened the window. */
  const unlessTooSoon =
    (goAhead: () => void) =>
    (e: React.MouseEvent): void => {
      const isTap = e.detail > 0;
      if (isTap && performance.now() - openedAt.current < DOUBLE_TAP_MS) return;
      goAhead();
    };

  return { windowProps, focusRef, unlessTooSoon };
}
