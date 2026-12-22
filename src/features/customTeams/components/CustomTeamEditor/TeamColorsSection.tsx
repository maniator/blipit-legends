import * as React from "react";

import {
  autoTeamColors,
  TEAM_COLOR_OPTIONS,
  teamColorsOf,
  uniformColors,
} from "@shared/utils/teamColors";

import type { TeamColors } from "@storage/types";

import type { EditorAction, EditorState } from "./editorState";
import { FieldHint, FormSection, GenerateBtn, SectionHeading } from "./styles";
import {
  ColorFieldset,
  ColorLegend,
  CustomColorInput,
  CustomColorLabel,
  ResetRow,
  Swatch,
  SwatchGrid,
  SwatchLabel,
  SwatchRadio,
} from "./teamColorsStyles";
import UniformPreview from "./UniformPreview";

type ColorFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
};

const ColorField: React.FunctionComponent<ColorFieldProps> = ({ id, label, value, onChange }) => {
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
    </ColorFieldset>
  );
};

type Props = {
  /** Decides the automatic colors, which show until the user picks some. */
  teamId: string;
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamColorsSection: React.FunctionComponent<Props> = ({ teamId, state, dispatch }) => {
  const colors = teamColorsOf({ id: teamId, colors: state.colors });
  const automatic = autoTeamColors(teamId);
  const isAutomatic =
    colors.primary === automatic.primary && colors.secondary === automatic.secondary;
  const home = uniformColors(colors, "home");
  const road = uniformColors(colors, "road");
  const accentShows =
    colors.primary !== colors.secondary &&
    [home.capLetter, home.lettering, road.lettering].includes(colors.secondary);
  const setColors = (change: Partial<TeamColors>) =>
    dispatch({ type: "SET_COLORS", colors: { ...colors, ...change } });

  return (
    <FormSection data-testid="team-colors-section">
      <SectionHeading>Team Colors</SectionHeading>
      <UniformPreview colors={colors} abbreviation={state.abbreviation} />
      <ColorField
        id="ct-color-main"
        label="Main color"
        value={colors.primary}
        onChange={(primary) => setColors({ primary })}
      />
      <ColorField
        id="ct-color-accent"
        label="Accent color"
        value={colors.secondary}
        onChange={(secondary) => setColors({ secondary })}
      />
      <FieldHint role="status">
        {!accentShows &&
          "This accent is hard to read on the main color, so the letters are white or black instead."}
      </FieldHint>
      <ResetRow>
        <GenerateBtn
          type="button"
          aria-disabled={isAutomatic}
          onClick={() => !isAutomatic && setColors(automatic)}
          data-testid="custom-team-colors-reset"
        >
          Use automatic colors
        </GenerateBtn>
      </ResetRow>
    </FormSection>
  );
};
