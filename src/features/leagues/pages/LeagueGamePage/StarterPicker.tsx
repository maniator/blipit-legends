import * as React from "react";

import { computeERA, formatIP } from "@blipit/league";
import type { StarterChoice } from "@feat/leagues/utils/starterChoices";

import { StarterList, StarterName, StarterOption, StarterRest, StarterStats } from "./styles";

type Props = {
  starters: StarterChoice[];
  /** Which game of its series this is. */
  game: number;
  /** The longest the series can get. */
  bestOf: number;
  chosenId: string | null;
  onChange: (id: string) => void;
};

const restOf = (
  { isRested, isNext, daysSincePitching, readyIn }: StarterChoice,
  { game, bestOf }: Pick<Props, "game" | "bestOf">,
) => {
  if (isRested) return isNext ? "Rested. Next in turn" : "Rested";
  const pitched = daysSincePitching === 1 ? "yesterday" : `${daysSincePitching} days ago`;
  const readyFor = game + readyIn;
  return [
    `Pitched ${pitched}`,
    readyFor <= bestOf ? `ready for game ${readyFor}` : "not ready in this series",
    isNext && "next in turn",
  ]
    .filter(Boolean)
    .join(", ");
};

const statsOf = ({ season }: StarterChoice): string => {
  const era = season && computeERA(season.earnedRuns, season.outsPitched);
  if (!season || era === null) return "Hasn't pitched this season";
  return `${era.toFixed(2)} ERA, ${formatIP(season.outsPitched)} IP, ${season.strikeouts} K`;
};

/** Who starts for the player's team. A tired pitcher is listed, but only starts when all are. */
const StarterPicker: React.FunctionComponent<Props> = ({
  starters,
  game,
  bestOf,
  chosenId,
  onChange,
}) => (
  <StarterList data-testid="starter-picker">
    <legend>Your starting pitcher</legend>
    {starters.map((starter) => {
      const isDisabled = !starter.isRested && !starter.isNext;
      return (
        <StarterOption key={starter.id} $isDisabled={isDisabled}>
          <input
            type="radio"
            name="starter"
            checked={starter.id === chosenId}
            disabled={isDisabled}
            onChange={() => onChange(starter.id)}
          />
          <StarterName>
            {starter.name}
            <StarterStats>{statsOf(starter)}</StarterStats>
          </StarterName>
          <StarterRest>{restOf(starter, { game, bestOf })}</StarterRest>
        </StarterOption>
      );
    })}
  </StarterList>
);

export default StarterPicker;
