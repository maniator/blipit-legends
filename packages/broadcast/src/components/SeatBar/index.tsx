import * as React from "react";

import type { SeatControls } from "../props";
import { QuietButton, TextButton } from "../shared.styles";
import { Bar } from "./styles";

type Props = {
  seat: SeatControls;
  /** The other controls have stepped out of the picture. */
  idle: boolean;
  /** The viewer tapped them away. */
  dismissed: boolean;
  onChangeSeat: () => void;
};

/** Where to look from a seat. Dragging looks anywhere else, and these lead back. */
const SeatBar: React.FunctionComponent<Props> = ({ seat, idle, dismissed, onChangeSeat }) => {
  const attention = React.useSyncExternalStore(seat.subscribe, seat.attention);
  const Play = attention === "play" ? TextButton : QuietButton;
  const Screen = attention === "screen" ? TextButton : QuietButton;
  return (
    <Bar
      role="group"
      aria-label="Your seat"
      data-testid="broadcast-seat"
      // Whoever looks away keeps the way back in sight.
      $hidden={dismissed || (idle && attention === "play")}
    >
      <Play type="button" aria-pressed={attention === "play"} onClick={() => seat.onLook("play")}>
        Watch the play
      </Play>
      <Screen
        type="button"
        aria-pressed={attention === "screen"}
        onClick={() => seat.onLook("screen")}
      >
        Big screen
      </Screen>
      <QuietButton type="button" onClick={onChangeSeat}>
        Change seat
      </QuietButton>
    </Bar>
  );
};

export default SeatBar;
