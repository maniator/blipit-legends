import * as React from "react";

import type { StarterChoice } from "@feat/leagues/utils/starterChoices";

import { StarterList, StarterName, StarterOption, StarterRest } from "./styles";

type Props = {
  starters: StarterChoice[];
  chosenId: string | null;
  onChange: (id: string) => void;
};

const restOf = ({ isRested, isNext, availability }: StarterChoice): string => {
  const rest = isRested ? "Rested" : `Tired, ${Math.round(availability * 100)}% ready`;
  return isNext ? `${rest}. Next in turn` : rest;
};

/** Who starts for the player's team. A tired pitcher is listed, but only starts when all are. */
const StarterPicker: React.FunctionComponent<Props> = ({ starters, chosenId, onChange }) => (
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
          <StarterName>{starter.name}</StarterName>
          <StarterRest>{restOf(starter)}</StarterRest>
        </StarterOption>
      );
    })}
  </StarterList>
);

export default StarterPicker;
