import * as React from "react";

import { automaticStripes, JERSEY_FRONTS, JERSEY_STRIPES, jerseyFrontOf } from "@blipit/league";
import Jersey from "@feat/customTeams/components/UniformDrawing/Jersey";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { teamColorsOf } from "@shared/utils/teamColors";

import type { JerseyFront, JerseyStripes, TeamJersey } from "@storage/types";

import { type EditorAction, type EditorState, logoChoiceOf } from "./editorState";
import { FieldHint, FormSection, GenerateBtn } from "./styles";
import { ColorFieldset, ColorLegend, ResetRow } from "./teamColorsStyles";
import {
  JerseyGrid,
  JerseyLabel,
  JerseyName,
  JerseyOption,
  JerseyRadio,
  JerseySvg,
} from "./teamJerseyStyles";
import { lettersOf } from "./UniformPreview";

const FRONT_NAMES: Record<JerseyFront, string> = {
  hatLogo: "Hat logo",
  shortName: "Short name",
  smallMascot: "Small mascot",
  bigMascot: "Big mascot",
};
const STRIPES_NAMES: Record<JerseyStripes, string> = {
  front: "Down the front",
  sleeves: "Sleeves and collar",
  frontAndSleeves: "Front and sleeves",
  pinstripes: "Pinstripes",
  none: "None",
};
const SHIRT_ONLY = "0 42 120 86";

type Choice = { value: string; name: string; checked: boolean; jersey: TeamJersey };

type ChoicesProps = {
  id: string;
  title: string;
  /** Said after the title, for everyone who can't tell from the pictures. */
  chosen: string;
  choices: Choice[];
  draw: (jersey: TeamJersey) => React.ReactNode;
  onPick: (jersey: TeamJersey) => void;
};

const Choices: React.FunctionComponent<ChoicesProps> = ({
  id,
  title,
  chosen,
  choices,
  draw,
  onPick,
}) => (
  <ColorFieldset data-testid={id}>
    <ColorLegend>
      {title}: <strong>{chosen}</strong>
    </ColorLegend>
    <JerseyGrid>
      {choices.map(({ value, name, checked, jersey }) => (
        <JerseyLabel key={value}>
          <JerseyRadio
            type="radio"
            name={id}
            value={value}
            checked={checked}
            onChange={() => onPick(jersey)}
            aria-label={name}
          />
          <JerseyOption>
            {draw(jersey)}
            <JerseyName aria-hidden="true">{name}</JerseyName>
          </JerseyOption>
        </JerseyLabel>
      ))}
    </JerseyGrid>
  </ColorFieldset>
);

type Props = {
  /** Decides the automatic colors, and small details of the logo. */
  teamId: string;
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamJerseySection: React.FunctionComponent<Props> = ({ teamId, state, dispatch }) => {
  /** What was picked before the automatic jersey, for as long as nothing else is picked. */
  const [undone, setUndone] = React.useState<TeamJersey>();
  // Typing a name or dragging a color must not wait for a dozen drawings.
  const shown = React.useDeferredValue(state);
  const { jersey } = state;
  const team = React.useMemo<TeamWithLogo>(
    () => ({ id: teamId, name: shown.name, city: shown.city, logo: logoChoiceOf(shown) }),
    [teamId, shown],
  );
  const colors = teamColorsOf({ id: teamId, colors: shown.colors });
  const letters = lettersOf(shown.abbreviation);
  const automatic = automaticStripes({ ...colors, abbreviation: letters });
  const front = jerseyFrontOf({ jersey, logo: logoChoiceOf(state) });
  const stripes = jersey?.stripes;

  const setJersey = (picked: TeamJersey | undefined) =>
    dispatch({ type: "SET_JERSEY", jersey: picked });
  const pick = (picked: TeamJersey) => {
    setUndone(undefined);
    setJersey(picked.front || picked.stripes ? picked : undefined);
  };
  const canReset = !!(jersey ?? undone);
  const reset = () => {
    if (!canReset) return;
    setUndone(jersey);
    setJersey(undone);
  };
  const atHome = (worn: TeamJersey) => (
    <JerseySvg viewBox={SHIRT_ONLY} aria-hidden="true">
      <Jersey team={{ ...team, jersey: worn }} colors={colors} letters={letters} site="home" />
    </JerseySvg>
  );

  return (
    <FormSection data-testid="team-jersey-section">
      <Choices
        id="ct-jersey-front"
        title="Front"
        chosen={FRONT_NAMES[front]}
        choices={JERSEY_FRONTS.map((value) => ({
          value,
          name: FRONT_NAMES[value],
          checked: value === front,
          jersey: { ...jersey, front: value },
        }))}
        draw={atHome}
        onPick={pick}
      />
      <Choices
        id="ct-jersey-stripes"
        title="Stripes"
        chosen={stripes ? STRIPES_NAMES[stripes] : `Automatic (${STRIPES_NAMES[automatic]})`}
        choices={[undefined, ...JERSEY_STRIPES].map((value) => ({
          value: value ?? "automatic",
          name: value ? STRIPES_NAMES[value] : "Automatic",
          checked: value === stripes,
          jersey: { ...jersey, stripes: value },
        }))}
        draw={atHome}
        onPick={pick}
      />
      <FieldHint role="status">
        {(stripes ?? automatic) === "pinstripes" &&
          "Only the home jersey has pinstripes. On the road, the sleeves and collar are striped."}
      </FieldHint>
      <ResetRow>
        <GenerateBtn
          type="button"
          aria-disabled={!canReset}
          onClick={reset}
          data-testid="jersey-reset"
        >
          {undone ? "Undo" : "Use the automatic jersey"}
        </GenerateBtn>
      </ResetRow>
    </FormSection>
  );
};
