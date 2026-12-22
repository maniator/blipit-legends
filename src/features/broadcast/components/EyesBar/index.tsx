import * as React from "react";

import type { EyesControls } from "../props";
import { Bar } from "../SeatBar/styles";
import { QuietButton, TextButton } from "../shared.styles";
import { Who } from "./styles";

type Props = {
  eyes: EyesControls;
  /** Whose eyes these are. */
  who: string;
  /** The other controls have stepped out of the picture. */
  idle: boolean;
  /** The viewer tapped them away. */
  dismissed: boolean;
  onChangePerson: () => void;
};

/** Leads back to the play after looking around, and to the list of people. */
const EyesBar: React.FunctionComponent<Props> = ({
  eyes,
  who,
  idle,
  dismissed,
  onChangePerson,
}) => {
  const following = React.useSyncExternalStore(eyes.subscribe, eyes.attention) === "play";
  const Play = following ? TextButton : QuietButton;
  return (
    <Bar
      role="group"
      aria-label="Your view"
      data-testid="broadcast-eyes"
      // Whoever looks away keeps the way back in sight.
      $hidden={dismissed || (idle && following)}
    >
      <Who role="status">{who}</Who>
      <Play type="button" aria-pressed={following} onClick={eyes.onFollow}>
        Watch the play
      </Play>
      <QuietButton type="button" onClick={onChangePerson}>
        Change person
      </QuietButton>
    </Bar>
  );
};

export default EyesBar;
