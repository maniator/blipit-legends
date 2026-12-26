import * as React from "react";

import type { EyesControls } from "../props";
import { Bar } from "../SeatBar/styles";
import { QuietButton, TextButton } from "../shared.styles";
import { Told, Who } from "./styles";
import { useExplained } from "./useExplained";

type Props = {
  eyes: EyesControls;
  /** Whose eyes these are. */
  who: string;
  /** The other controls have stepped out of the picture. */
  idle: boolean;
  /** The viewer tapped them away. */
  dismissed: boolean;
  onChangePerson: () => void;
  /** To the stands, where the viewer can look around. */
  onTakeSeat: () => void;
};

/** Says whose eyes these are, and why the view does not turn to whoever tries to turn it. */
const EyesBar: React.FunctionComponent<Props> = ({
  eyes,
  who,
  idle,
  dismissed,
  onChangePerson,
  onTakeSeat,
}) => {
  const bar = React.useRef<HTMLDivElement>(null);
  const explained = useExplained(eyes.onAttempt, bar);
  return (
    <Bar
      ref={bar}
      role="group"
      aria-label="Your view"
      data-testid="broadcast-eyes"
      $hidden={!explained && (dismissed || idle)}
    >
      <Who role="status">{who}</Who>
      {/* Always there, because screen readers only read what is new in a status they know. */}
      <Told role="status" data-testid="eyes-locked">
        {explained && <span>You see what they see. To look around, take a seat.</span>}
      </Told>
      {explained && (
        <TextButton type="button" onClick={onTakeSeat}>
          Take a seat
        </TextButton>
      )}
      <QuietButton type="button" onClick={onChangePerson}>
        Change person
      </QuietButton>
    </Bar>
  );
};

export default EyesBar;
