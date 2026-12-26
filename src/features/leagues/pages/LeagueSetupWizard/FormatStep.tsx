import * as React from "react";

import { SEASON_FORMATS } from "@blipit/league";
import {
  type PlayoffChoice,
  PLAYOFFS,
  seasonFormatOf,
  type WizardAction,
  type WizardState,
} from "@feat/leagues/wizard/wizardReducer";

import {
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
  const sizes = SEASON_FORMATS.filter(
    ({ teams }, i) => SEASON_FORMATS.findIndex((format) => format.teams === teams) === i,
  );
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
            {sizes.map(({ preset, seasonLength, teams }) => (
              <RadioOption key={teams}>
                <input
                  type="radio"
                  name="seasonSize"
                  checked={teams === chosen.teams}
                  onChange={() => dispatch({ type: "SET_FORMAT", preset, seasonLength })}
                />
                {teams} teams
              </RadioOption>
            ))}
          </RadioRow>
          {chosen.hasDivisions && (
            <FieldHint>
              Two leagues of two divisions, kept in later seasons. Rivals in a division meet more
              often, and four teams of each league reach the playoffs. You can change the random
              draw in a later step.
            </FieldHint>
          )}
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
        {!chosen.hasDivisions && (
          <div role="radiogroup" aria-labelledby="playoffs-label" aria-describedby="playoffs-hint">
            <FieldLabel as="div" id="playoffs-label">
              Playoffs
            </FieldLabel>
            <RadioRow>
              {(Object.keys(PLAYOFFS) as PlayoffChoice[]).map((playoffFormat) => (
                <RadioOption key={playoffFormat}>
                  <input
                    type="radio"
                    name="playoffs"
                    checked={state.playoffFormat === playoffFormat}
                    onChange={() => dispatch({ type: "SET_PLAYOFF_FORMAT", playoffFormat })}
                  />
                  {PLAYOFFS[playoffFormat].label}
                </RadioOption>
              ))}
            </RadioRow>
            <FieldHint id="playoffs-hint">{PLAYOFFS[state.playoffFormat].hint}</FieldHint>
          </div>
        )}
      </FieldGroup>
    </StepContainer>
  );
};

export default FormatStep;
