import * as React from "react";

import { Bar } from "../FreeViewBar/styles";
import type { SeatControls } from "../props";
import { QuietButton, TextButton } from "../shared.styles";

/** Where to look from a seat. Dragging looks anywhere else, and these lead back. */
const SeatBar: React.FunctionComponent<{ seat: SeatControls }> = ({ seat }) => {
  const attention = React.useSyncExternalStore(seat.subscribe, seat.attention);
  const Play = attention === "play" ? TextButton : QuietButton;
  const Screen = attention === "screen" ? TextButton : QuietButton;
  return (
    <Bar role="group" aria-label="Your seat" data-testid="broadcast-seat">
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
    </Bar>
  );
};

export default SeatBar;
