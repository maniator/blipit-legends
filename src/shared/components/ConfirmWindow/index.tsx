import * as React from "react";

import { Actions, Body, GoAheadButton, Title, WayOutButton, Window } from "./styles";
import { useQuestionWindow } from "./useQuestionWindow";

type Props = {
  title: string;
  /** What happens, and what is lost. */
  children: React.ReactNode;
  /** Says what it does, such as "Delete". */
  goAhead: string;
  wayOut?: string;
  /** Nothing is lost by going ahead, so its button isn't the color of danger. */
  isSafe?: boolean;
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
  isSafe = false,
  onGoAhead,
  onClose,
}) => {
  const { windowProps, focusRef, unlessTooSoon } = useQuestionWindow(onClose);
  const id = React.useId();

  return (
    <Window
      {...windowProps}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      data-testid="confirm-window"
    >
      <Body>
        <Title id={`${id}-title`}>{title}</Title>
        <div id={`${id}-body`}>{children}</div>
      </Body>
      <Actions>
        <WayOutButton
          ref={focusRef}
          type="button"
          onClick={onClose}
          data-testid="confirm-window-way-out"
        >
          {wayOut}
        </WayOutButton>
        <GoAheadButton
          type="button"
          $isSafe={isSafe}
          onClick={unlessTooSoon(onGoAhead)}
          data-testid="confirm-window-go-ahead"
        >
          {goAhead}
        </GoAheadButton>
      </Actions>
    </Window>
  );
};

export default ConfirmWindow;
