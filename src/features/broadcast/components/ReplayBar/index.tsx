import * as React from "react";

import type { ReplayControls } from "../props";
import { QuietButton, SelectBox } from "../shared.styles";
import { Badge, Bar, Seek } from "./styles";

const RATES = [
  { value: 1, label: "1x" },
  { value: 0.5, label: "0.5x" },
  { value: 0.25, label: "0.25x" },
] as const;

const ReplayBar: React.FunctionComponent<{ replay: ReplayControls }> = ({ replay }) => {
  const percent = Math.round(replay.position * 100);
  return (
    <Bar role="group" aria-label="Replay controls" data-testid="replay-bar">
      <Badge>Replay</Badge>
      <Seek
        type="range"
        min={0}
        max={100}
        value={percent}
        onChange={(e) => replay.onSeek(Number(e.target.value) / 100)}
        aria-label="Replay position"
        aria-valuetext={`${percent}%`}
      />
      <SelectBox
        value={replay.rate}
        onChange={(e) => replay.onRateChange(Number(e.target.value))}
        aria-label="Replay speed"
      >
        {RATES.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectBox>
      <QuietButton type="button" onClick={replay.onExit}>
        Live
      </QuietButton>
    </Bar>
  );
};

export default ReplayBar;
