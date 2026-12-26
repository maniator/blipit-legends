import * as React from "react";

import type { EditorAction, EditorState } from "./editorState";
import {
  FieldGroup,
  FieldHint,
  FieldLabel,
  FormSection,
  NumberError,
  TeamInfoGrid,
  TeamInfoSecondRow,
  TextInput,
} from "./styles";

type Props = {
  state: EditorState;
  isEditMode: boolean;
  /** The team is in a season, so its names stay. */
  isLocked: boolean;
  /** Marks empty fields as wrong once the user tried to save. */
  tried: boolean;
  /** Another team has this name. */
  isNameTaken: boolean;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamInfoSection: React.FunctionComponent<Props> = ({
  state,
  isEditMode,
  isLocked,
  tried,
  isNameTaken,
  dispatch,
}) => {
  const cityTrimmed = state.city.trim();
  const nameTrimmed = state.name.trim();
  const shortLength = state.abbreviation.trim().length;
  const nameError = tried
    ? !nameTrimmed
      ? "Your team needs a name."
      : isNameTaken && "You already have a team with this name."
    : "";
  const shortError = tried && (shortLength < 2 || shortLength > 3) && "Use 2 or 3 letters.";

  return (
    <FormSection as="fieldset" disabled={isLocked}>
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
            aria-required="true"
            aria-invalid={nameError ? "true" : undefined}
            aria-describedby={nameError ? "ct-name-error ct-name-hint" : "ct-name-hint"}
            data-testid="custom-team-name-input"
          />
          {nameError && <NumberError id="ct-name-error">{nameError}</NumberError>}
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
              aria-required="true"
              aria-invalid={shortError ? "true" : undefined}
              aria-describedby={shortError ? "ct-abbrev-error" : undefined}
              data-testid="custom-team-abbreviation-input"
            />
            {shortError && <NumberError id="ct-abbrev-error">{shortError}</NumberError>}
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
      <FieldHint>* Required</FieldHint>
      {isEditMode && (
        <FieldHint>
          You can rename the team and its players at any time, except during a season they play in.
          Games already saved keep the old names.
        </FieldHint>
      )}
    </FormSection>
  );
};
