import * as React from "react";

import {
  autoTeamColors,
  TEAM_COLOR_OPTIONS,
  teamColorsOf,
  uniformColors,
} from "@shared/utils/teamColors";

import type { TeamColors } from "@storage/types";

import type { EditorAction, EditorState } from "./editorState";
import { FieldHint, FormSection, GenerateBtn } from "./styles";
import {
  ColorFieldset,
  ColorLegend,
  CustomColorInput,
  CustomColorLabel,
  ResetRow,
  RoadHint,
  Swatch,
  SwatchGrid,
  SwatchLabel,
  SwatchRadio,
} from "./teamColorsStyles";

type ColorFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Says when the uniform can't use the color as picked. */
  hint: React.ReactNode;
};

const ColorField: React.FunctionComponent<ColorFieldProps> = ({
  id,
  label,
  value,
  onChange,
  hint,
}) => {
  const chosen = TEAM_COLOR_OPTIONS.find((option) => option.value === value);
  return (
    <ColorFieldset data-testid={id}>
      <ColorLegend>
        {label}: <strong>{chosen?.name ?? "Custom"}</strong>
      </ColorLegend>
      <SwatchGrid>
        {TEAM_COLOR_OPTIONS.map((option) => (
          <SwatchLabel key={option.value} title={option.name}>
            <SwatchRadio
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-label={option.name}
            />
            <Swatch style={{ background: option.value }} />
          </SwatchLabel>
        ))}
      </SwatchGrid>
      <CustomColorLabel>
        <CustomColorInput
          type="color"
          value={value}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            onChange(e.target.value.toLowerCase())
          }
          data-testid={`${id}-custom`}
        />
        Pick any other {label.toLowerCase()}
      </CustomColorLabel>
      <FieldHint role="status">{hint}</FieldHint>
    </ColorFieldset>
  );
};

type Props = {
  /** Decides the automatic colors, which show until the user picks some. */
  teamId: string;
  /** What a generated team wore when the editor opened. It gets those back, not automatic ones. */
  generatedColors?: TeamColors;
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamColorsSection: React.FunctionComponent<Props> = ({
  teamId,
  generatedColors,
  state,
  dispatch,
}) => {
  const colors = teamColorsOf({ id: teamId, colors: state.colors });
  const original = generatedColors ?? autoTeamColors(teamId);
  const isOriginal = colors.primary === original.primary && colors.secondary === original.secondary;
  const home = uniformColors(colors, "home");
  const road = uniformColors(colors, "road");
  const accentShows =
    colors.primary !== colors.secondary &&
    [home.capLetter, home.lettering, road.lettering].includes(colors.secondary);
  const paleRoad = road.jersey !== colors.primary;
  const setColors = (change: Partial<TeamColors>) =>
    dispatch({ type: "SET_COLORS", colors: { ...colors, ...change } });

  return (
    <FormSection data-testid="team-colors-section">
      <RoadHint>
        Home jerseys are white. Road jerseys are your main color. Teams can pick the same colors,
        but when a game starts the road team changes so the two sides do not match.
      </RoadHint>
      <ColorField
        id="ct-color-main"
        label="Main color"
        value={colors.primary}
        onChange={(primary) => setColors({ primary })}
        hint={
          paleRoad &&
          "On the road it wears gray, because this color could pass for the home whites."
        }
      />
      <ColorField
        id="ct-color-accent"
        label="Accent color"
        value={colors.secondary}
        onChange={(secondary) => setColors({ secondary })}
        hint={
          !accentShows &&
          "This accent is hard to read on the main color, so the letters are white or black instead."
        }
      />
      <ResetRow>
        <GenerateBtn
          type="button"
          aria-disabled={isOriginal}
          onClick={() => !isOriginal && setColors(original)}
          data-testid="custom-team-colors-reset"
        >
          {generatedColors ? "Undo color change" : "Use automatic colors"}
        </GenerateBtn>
      </ResetRow>
    </FormSection>
  );
};
