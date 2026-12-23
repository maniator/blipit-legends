import * as React from "react";

import { generateDefaultCustomTeamDraft } from "@feat/customTeams/generation/generateDefaultTeam";
import Icon from "@shared/components/Icon";

import type { EditorAction, EditorState } from "./editorState";
import { openSpots } from "./editorState";
import {
  FieldGroup,
  FieldHint,
  FieldLabel,
  FormSection,
  GenerateBtn,
  IdentityLockHint,
  ReadOnlyInput,
  SectionHeading,
  StartButtons,
  TeamInfoGrid,
  TeamInfoSecondRow,
  TextInput,
} from "./styles";

// Module-level counter seeded from the current timestamp so each page load
// produces different defaults, and successive Generate clicks differ within a session.
let _generateCounter = Date.now() | 0;

type Props = {
  state: EditorState;
  isEditMode: boolean;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamInfoSection: React.FunctionComponent<Props> = ({
  state,
  isEditMode,
  dispatch,
}) => {
  const drafted = () => generateDefaultCustomTeamDraft(++_generateCounter);
  const handleGenerate = () => {
    dispatch({ type: "APPLY_DRAFT", draft: drafted() });
  };
  const open = openSpots(state);
  const openCount = open.lineup.length + open.bench + open.pitchers;
  const hasPlayers = state.lineup.length + state.bench.length + state.pitchers.length > 0;

  const cityTrimmed = state.city.trim();
  const nameTrimmed = state.name.trim();

  return (
    <FormSection>
      <SectionHeading>Team Info</SectionHeading>
      <TeamInfoGrid>
        <FieldGroup>
          <FieldLabel htmlFor="ct-name">Team Name *</FieldLabel>
          {isEditMode ? (
            <ReadOnlyInput
              id="ct-name"
              value={state.name}
              readOnly
              aria-readonly="true"
              data-testid="custom-team-name-input"
            />
          ) : (
            <>
              <TextInput
                id="ct-name"
                value={state.name}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })
                }
                placeholder="e.g. Eagles"
                aria-invalid={!state.name.trim() && !!state.error ? "true" : undefined}
                aria-describedby="ct-name-hint"
                data-testid="custom-team-name-input"
              />
              <FieldHint id="ct-name-hint">
                {nameTrimmed || cityTrimmed ? (
                  <>
                    Shown in games as{" "}
                    <strong>
                      {cityTrimmed ? `${cityTrimmed} ` : ""}
                      {nameTrimmed || "…"}
                    </strong>
                  </>
                ) : (
                  "Leave the city out: it has its own box. City and name show together, like Austin Eagles."
                )}
              </FieldHint>
            </>
          )}
        </FieldGroup>
        <TeamInfoSecondRow>
          <FieldGroup>
            <FieldLabel htmlFor="ct-abbrev">Short name * (2–3 letters)</FieldLabel>
            {isEditMode ? (
              <ReadOnlyInput
                id="ct-abbrev"
                value={state.abbreviation}
                readOnly
                aria-readonly="true"
                data-testid="custom-team-abbreviation-input"
              />
            ) : (
              <TextInput
                id="ct-abbrev"
                value={state.abbreviation}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  dispatch({
                    type: "SET_FIELD",
                    field: "abbreviation",
                    value: e.target.value.toUpperCase(),
                  })
                }
                placeholder="e.g. EAG"
                maxLength={3}
                aria-invalid={
                  !!state.error &&
                  (!state.abbreviation.trim() ||
                    state.abbreviation.trim().length < 2 ||
                    state.abbreviation.trim().length > 3)
                    ? "true"
                    : undefined
                }
                data-testid="custom-team-abbreviation-input"
              />
            )}
          </FieldGroup>
          <FieldGroup>
            <FieldLabel htmlFor="ct-city">City</FieldLabel>
            {isEditMode ? (
              <ReadOnlyInput
                id="ct-city"
                value={state.city}
                readOnly
                aria-readonly="true"
                data-testid="custom-team-city-input"
              />
            ) : (
              <TextInput
                id="ct-city"
                value={state.city}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  dispatch({ type: "SET_FIELD", field: "city", value: e.target.value })
                }
                placeholder="e.g. Austin"
                data-testid="custom-team-city-input"
              />
            )}
          </FieldGroup>
        </TeamInfoSecondRow>
      </TeamInfoGrid>
      {isEditMode && (
        <IdentityLockHint>
          <Icon name="lock" /> Team identity fields and player names are locked after creation.
        </IdentityLockHint>
      )}
      {!isEditMode && (
        <>
          <StartButtons>
            <GenerateBtn
              type="button"
              onClick={handleGenerate}
              data-testid="custom-team-regenerate-defaults-button"
            >
              <Icon name="random" /> Generate Random Team
            </GenerateBtn>
            {hasPlayers && openCount > 0 && (
              <GenerateBtn
                type="button"
                onClick={() => dispatch({ type: "FILL_ROSTER", draft: drafted() })}
                data-testid="custom-team-fill-roster-button"
              >
                Fill the {openCount} open {openCount === 1 ? "spot" : "spots"}
              </GenerateBtn>
            )}
            {!!state.replacedRosters?.length && (
              <GenerateBtn
                type="button"
                onClick={() => dispatch({ type: "UNDO_DRAFT" })}
                data-testid="custom-team-undo-generate-button"
              >
                Bring back my last roster
              </GenerateBtn>
            )}
          </StartButtons>
          <FieldHint>
            {hasPlayers
              ? "A new random team replaces the players below, and keeps the name and city you typed."
              : "Fills in a name and 18 players, ready to play. You can change any of it. A name or city you typed stays."}
          </FieldHint>
        </>
      )}
    </FormSection>
  );
};
