import * as React from "react";

import { SEASON_FORMATS } from "@blipit/league";
import {
  seasonFormatOf,
  type WizardAction,
  type WizardState,
} from "@feat/leagues/wizard/wizardReducer";

import {
  DisabledBadge,
  FieldGroup,
  FieldHint,
  FieldLabel,
  RadioOption,
  RadioRow,
  StepContainer,
  StepTitle,
} from "./styles";

interface Props {
  state: WizardState;
  dispatch: React.Dispatch<WizardAction>;
}

/** How many teams, and how many games each of them plays. */
const FormatStep: React.FunctionComponent<Props> = ({ state, dispatch }) => {
  const chosen = seasonFormatOf(state);
  const lengths = SEASON_FORMATS.filter(({ preset }) => preset === chosen.preset);
  const gamesInAll = (chosen.teams * chosen.gamesPerTeam) / 2;

  return (
    <StepContainer>
      <StepTitle>Format &amp; Length</StepTitle>
      <FieldGroup>
        <div role="radiogroup" aria-labelledby="season-size">
          <FieldLabel as="div" id="season-size">
            League size
          </FieldLabel>
          <RadioRow>
            <RadioOption>
              <input type="radio" name="seasonSize" checked readOnly />8 teams
            </RadioOption>
            <RadioOption style={{ opacity: 0.5 }}>
              <input type="radio" name="seasonSize" disabled />
              16 teams <DisabledBadge>Coming soon</DisabledBadge>
            </RadioOption>
          </RadioRow>
        </div>
        <div role="radiogroup" aria-labelledby="season-length">
          <FieldLabel as="div" id="season-length">
            Games for each team
          </FieldLabel>
          <RadioRow>
            {lengths.map(({ preset, seasonLength, gamesPerTeam }) => (
              <RadioOption key={seasonLength}>
                <input
                  type="radio"
                  name="seasonLength"
                  checked={seasonLength === chosen.seasonLength}
                  onChange={() => dispatch({ type: "SET_FORMAT", preset, seasonLength })}
                />
                {gamesPerTeam} games
              </RadioOption>
            ))}
          </RadioRow>
          <FieldHint aria-live="polite">{gamesInAll} games in all.</FieldHint>
        </div>
      </FieldGroup>
    </StepContainer>
  );
};

export default FormatStep;
