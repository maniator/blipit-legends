import * as React from "react";

import type { EditorAction, EditorState } from "./editorState";
import {
  FieldGroup,
  FieldHint,
  FieldLabel,
  FormSection,
  TeamInfoGrid,
  TeamInfoSecondRow,
  TextInput,
} from "./styles";

type Props = {
  state: EditorState;
  isEditMode: boolean;
  /** Marks empty fields as wrong once the user tried to save. */
  tried: boolean;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamInfoSection: React.FunctionComponent<Props> = ({
  state,
  isEditMode,
  tried,
  dispatch,
}) => {
  const cityTrimmed = state.city.trim();
  const nameTrimmed = state.name.trim();

  return (
    <FormSection>
      <TeamInfoGrid>
        <FieldGroup>
          <FieldLabel htmlFor="ct-name">Team Name *</FieldLabel>
          <TextInput
            id="ct-name"
            value={state.name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })
            }
            placeholder="e.g. Eagles"
            aria-invalid={!state.name.trim() && tried ? "true" : undefined}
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
        </FieldGroup>
        <TeamInfoSecondRow>
          <FieldGroup>
            <FieldLabel htmlFor="ct-abbrev">Short name * (2–3 letters)</FieldLabel>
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
                tried &&
                (!state.abbreviation.trim() ||
                  state.abbreviation.trim().length < 2 ||
                  state.abbreviation.trim().length > 3)
                  ? "true"
                  : undefined
              }
              data-testid="custom-team-abbreviation-input"
            />
          </FieldGroup>
          <FieldGroup>
            <FieldLabel htmlFor="ct-city">City</FieldLabel>
            <TextInput
              id="ct-city"
              value={state.city}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                dispatch({ type: "SET_FIELD", field: "city", value: e.target.value })
              }
              placeholder="e.g. Austin"
              data-testid="custom-team-city-input"
            />
          </FieldGroup>
        </TeamInfoSecondRow>
      </TeamInfoGrid>
      {isEditMode && (
        <FieldHint>
          You can rename the team and its players at any time, except during a season they play in.
          Games already saved keep the old names.
        </FieldHint>
      )}
    </FormSection>
  );
};
