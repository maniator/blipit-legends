import * as React from "react";

import { ANNOUNCERS } from "@feat/broadcast/booth";
import type { BoothLine } from "@feat/broadcast/booth/types";

import { Bars, Line, Matchup, OnAir, Set, Speaker } from "./styles";

type Props = {
  /** What is being said right now. */
  caption: BoothLine | null;
  state: "live" | "paused" | "over";
  /** Plays go by quicker than anyone can call them. */
  tooFast: boolean;
  reducedMotion: boolean;
  game: readonly [string, string];
  /** The cards of the introductions are up, in the corner under the words. */
  pregame: boolean;
};

const SIGN = { live: "On the air", paused: "Paused", over: "Final" };
const BARS = [0.35, 0.7, 1, 0.55, 0.85, 0.45, 0.75, 0.3, 0.6];

/** What there is to see on the radio: who is talking, and their words. */
const RadioScreen: React.FunctionComponent<Props> = ({
  caption,
  state,
  tooFast,
  reducedMotion,
  game,
  pregame,
}) => {
  // The last line stays up through a pause in the talk, so it can be read to the end.
  const [last, setLast] = React.useState(caption);
  if (caption && caption !== last) setLast(caption);
  const line = caption ?? (tooFast ? null : last);
  const onAir = state === "live";
  return (
    <Set data-testid="radio-screen" $introducing={pregame}>
      <OnAir $lit={onAir}>{SIGN[state]}</OnAir>
      <Matchup data-spare="">
        {game[0]} at {game[1]}
      </Matchup>
      <Bars data-spare="" aria-hidden="true" $moving={onAir && caption !== null && !reducedMotion}>
        {BARS.map((height, i) => (
          <i key={i} style={{ height: `${height * 100}%`, animationDelay: `${-i * 0.17}s` }} />
        ))}
      </Bars>
      {line && (
        <>
          <Speaker>{ANNOUNCERS[line.speaker].full}</Speaker>
          <Line data-testid="radio-line">{line.text}</Line>
        </>
      )}
      {!line && tooFast && onAir && (
        <Matchup>Plays go by too fast to call at this speed. Slow down to hear them.</Matchup>
      )}
    </Set>
  );
};

export default RadioScreen;
