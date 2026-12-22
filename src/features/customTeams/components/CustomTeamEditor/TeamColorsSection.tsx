import * as React from "react";

import { broadcastSupport } from "@feat/broadcast/support";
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
  ColorsLayout,
  CustomColorInput,
  CustomColorLabel,
  PreviewColumn,
  PreviewRow,
  ResetRow,
  Swatch,
  SwatchGrid,
  SwatchLabel,
  SwatchRadio,
} from "./teamColorsStyles";
import UniformPreview from "./UniformPreview";

/** Three.js and the player models load only once somebody asks to see them. */
const UniformModel = React.lazy(() => import("@feat/broadcast/components/UniformModel"));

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
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamColorsSection: React.FunctionComponent<Props> = ({ teamId, state, dispatch }) => {
  const [in3D, setIn3D] = React.useState(false);
  const [canShow3D] = React.useState(() => broadcastSupport() === null);
  const colors = teamColorsOf({ id: teamId, colors: state.colors });
  const automatic = autoTeamColors(teamId);
  const isAutomatic =
    colors.primary === automatic.primary && colors.secondary === automatic.secondary;
  const home = uniformColors(colors, "home");
  const road = uniformColors(colors, "road");
  const accentShows =
    colors.primary !== colors.secondary &&
    [home.capLetter, home.lettering, road.lettering].includes(colors.secondary);
  const paleMain = road.jersey !== colors.primary;
  const letters = (state.abbreviation.trim() || "BL").toUpperCase();
  const player = state.lineup[0]?.name.trim().split(/\s+/).pop() ?? "";
  const setColors = (change: Partial<TeamColors>) =>
    dispatch({ type: "SET_COLORS", colors: { ...colors, ...change } });

  return (
    <FormSection data-testid="team-colors-section">
      <SectionHeading>Team Colors</SectionHeading>
      <ColorsLayout>
        <PreviewColumn>
          {in3D ? (
            <React.Suspense fallback={null}>
              <UniformModel colors={colors} abbreviation={letters} player={player} />
            </React.Suspense>
          ) : (
            <UniformPreview colors={colors} abbreviation={state.abbreviation} />
          )}
          {canShow3D && (
            <PreviewRow>
              <GenerateBtn
                type="button"
                onClick={() => setIn3D((shown) => !shown)}
                data-testid="uniform-3d-toggle"
              >
                {in3D ? "Back to the simple picture" : "See it on 3D players"}
              </GenerateBtn>
            </PreviewRow>
          )}
          <FieldHint>
            At home your team always wears these. On the road against a team in a similar main
            color, it wears its accent, black or silver instead.
          </FieldHint>
        </PreviewColumn>
        <div>
          <ColorField
            id="ct-color-main"
            label="Main color"
            value={colors.primary}
            onChange={(primary) => setColors({ primary })}
            hint={
              paleMain &&
              "Too light for a road jersey: it could pass for the home whites. The cap wears it, and the road jersey is gray."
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
              aria-disabled={isAutomatic}
              onClick={() => !isAutomatic && setColors(automatic)}
              data-testid="custom-team-colors-reset"
            >
              Use automatic colors
            </GenerateBtn>
          </ResetRow>
        </div>
      </ColorsLayout>
    </FormSection>
  );
};
