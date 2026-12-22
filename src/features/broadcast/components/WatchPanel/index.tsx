import * as React from "react";

import type { BroadcastSettings, Watching } from "../settings";
import { chooseWatching, WATCH_OPTIONS } from "../settings";
import SeatPicker from "./SeatPicker";
import { Hint, Way, Ways } from "./styles";

type Props = {
  settings: BroadcastSettings;
  onChange: (patch: Partial<BroadcastSettings>) => void;
  /** Why only radio works here. Null when all three do. */
  pictureProblem?: string | null;
};

const HINTS: Record<Watching, string> = {
  tv: "The broadcast cameras and the television announcers.",
  radio: "Only the sound, with the radio announcers. Easy on battery and data.",
  seat: "Pick a seat and hear the park: the crowd, the organ and the stadium announcer.",
};

/** How to follow the game: on television, on the radio, or from a seat in the ballpark. */
const WatchPanel: React.FunctionComponent<Props> = ({
  settings,
  onChange,
  pictureProblem = null,
}) => {
  const { watching } = settings;
  const name = React.useId();
  return (
    <div data-testid="broadcast-watch">
      <Ways role="radiogroup" aria-label="Ways to follow the game">
        {WATCH_OPTIONS.map(({ value, label }) => (
          <Way key={value}>
            <input
              type="radio"
              name={name}
              value={value}
              checked={watching === value}
              disabled={value !== "radio" && pictureProblem !== null}
              onChange={() => onChange(chooseWatching(settings, value))}
            />
            {label}
          </Way>
        ))}
      </Ways>
      <Hint>{HINTS[watching]}</Hint>
      {pictureProblem && <Hint>{pictureProblem}</Hint>}
      {watching === "seat" && (
        <SeatPicker seat={settings.seat} onChoose={(seat) => onChange({ seat })} />
      )}
    </div>
  );
};

export default WatchPanel;
