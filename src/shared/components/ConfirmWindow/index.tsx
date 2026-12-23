import * as React from "react";

import { Actions, Body, GoAheadButton, Title, WayOutButton, Window } from "./styles";

/** A second tap of the finger that opened the window must not answer it. */
const DOUBLE_TAP_MS = 400;

type Props = {
  title: string;
  /** What happens, and what is lost. */
  children: React.ReactNode;
  /** Says what it does, such as "Delete". */
  goAhead: string;
  wayOut?: string;
  onGoAhead: () => void;
  /** The way out, Escape and a tap beside the window all come here and must change nothing. */
  onClose: () => void;
};

/**
 * Asks before something is deleted or thrown away. Render it while the question is open; focus
 * starts on the way out, and goes back to where it was when the window goes. The rules it follows
 * are in docs/windows-and-buttons.md.
 */
const ConfirmWindow: React.FunctionComponent<Props> = ({
  title,
  children,
  goAhead,
  wayOut = "Cancel",
  onGoAhead,
  onClose,
}) => {
  const windowRef = React.useRef<HTMLDialogElement>(null);
  const wayOutRef = React.useRef<HTMLButtonElement>(null);
  const openedAt = React.useRef(0);
  const id = React.useId();

  React.useLayoutEffect(() => {
    const dialog = windowRef.current;
    dialog?.showModal();
    openedAt.current = performance.now();
    wayOutRef.current?.focus();
    // Closing it, rather than only removing it, gives focus back.
    return () => dialog?.close();
  }, []);

  return (
    <Window
      ref={windowRef}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        // Escape belongs to this window alone, not to what is behind it.
        if (e.key === "Escape") e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        const isBeside = e.target === e.currentTarget;
        if (isBeside && performance.now() - openedAt.current > DOUBLE_TAP_MS) onClose();
      }}
      data-testid="confirm-window"
    >
      <Body>
        <Title id={`${id}-title`}>{title}</Title>
        <div id={`${id}-body`}>{children}</div>
      </Body>
      <Actions>
        <WayOutButton
          ref={wayOutRef}
          type="button"
          onClick={onClose}
          data-testid="confirm-window-way-out"
        >
          {wayOut}
        </WayOutButton>
        <GoAheadButton
          type="button"
          onClick={(e) => {
            const isTap = e.detail > 0;
            if (isTap && performance.now() - openedAt.current < DOUBLE_TAP_MS) return;
            onGoAhead();
          }}
          data-testid="confirm-window-go-ahead"
        >
          {goAhead}
        </GoAheadButton>
      </Actions>
    </Window>
  );
};

export default ConfirmWindow;
