import * as React from "react";

import UniformModel from "@blipit/broadcast/components/UniformModel";
import { canRun3D } from "@blipit/broadcast/support";
import { throwingHand } from "@blipit/broadcast/timeline/cast";
import { surnameOf } from "@blipit/league";
import type { UniformPlayer, UniformShot } from "@blipit/scene3d/renderer/UniformScene";
import { resolvePitcherHandedness } from "@feat/gameplay/context/handednessMatchup";
import { TEAM_COLOR_OPTIONS, teamColorsOf } from "@shared/utils/teamColors";

import type { PlayerLook } from "@storage/types";

import { FacePicture } from "./controlStyles";
import {
  type EditorBatterPlayer,
  type EditorPlayer,
  type EditorState,
  logoChoiceOf,
} from "./editorState";
import { facePosition } from "./faceCatalog";
import { positionName } from "./playerConstants";
import { PlayerDrawing, StillFace } from "./playerStyles";
import { GenerateBtn } from "./styles";
import UniformPreview, { lettersOf } from "./UniformPreview";
import { PictureCaption, PictureNote, StageFrame } from "./workspaceStyles";

type Props = {
  teamId: string;
  state: EditorState;
  /** Shows this player alone, instead of the team's uniforms on two of them. */
  player?: EditorPlayer;
  looks: ReadonlyMap<string, PlayerLook>;
  savedNumbers: ReadonlyMap<string, number>;
  /** The part of that player to look at. */
  shot?: UniformShot;
  /** Shows them with a bat, whatever they play. */
  withBat?: boolean;
  /** Buttons and words over the picture. */
  children?: React.ReactNode;
};

/** People who asked their browser to save data get the 2 MB of 3D only when they want it. */
const savesData = (): boolean =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

const colorName = (value: string): string =>
  TEAM_COLOR_OPTIONS.find((option) => option.value === value)?.name ?? "Custom color";

const holdsAt = (position: string): UniformPlayer["holds"] =>
  position === "DH" ? "bat" : position === "C" ? "mitt" : "glove";

const armOf = (player: EditorPlayer): "L" | "R" => {
  if (player.role === "pitcher") return resolvePitcherHandedness(player.handedness, player.id);
  return throwingHand(player.handedness, player.throwingHand);
};

/** One player with a glove for the home uniform and one with a bat for the road. */
const pairFrom = (lineup: readonly EditorBatterPlayer[]): [EditorPlayer, EditorPlayer] | null => {
  const fielder = lineup.find(({ position }) => position === "SS") ?? lineup[0];
  const others = lineup.filter((player) => player !== fielder);
  const batter = others.find(({ position }) => position === "CF") ?? others[0];
  return batter ? [fielder, batter] : null;
};

export const TeamStage: React.FunctionComponent<Props> = ({
  teamId,
  state,
  player,
  looks,
  savedNumbers,
  shot = "waist",
  withBat = false,
  children,
}) => {
  const [canShow3D] = React.useState(canRun3D);
  const [wants3D, setWants3D] = React.useState(() => !savesData());
  const { name, city, jersey, abbreviation } = state;
  const colors = teamColorsOf({ id: teamId, colors: state.colors });
  const team = { id: teamId, name, city, logo: logoChoiceOf(state), jersey };

  const uniformed = (one: EditorPlayer, bats = false): UniformPlayer => {
    const holds = bats ? "bat" : holdsAt(one.position);
    const number = one.jerseyNumber ?? savedNumbers.get(one.id);
    return {
      id: `${teamId}:${one.id}`,
      lastName: surnameOf(one.name),
      number: number === undefined ? "" : `${number}`,
      look: looks.get(one.id),
      holds,
      side: holds === "bat" ? (one.handedness === "L" ? "L" : "R") : armOf(one),
    };
  };
  const pair = pairFrom(state.lineup);
  const showsBat = withBat || player?.position === "DH";
  const players = player
    ? [uniformed(player, showsBat)]
    : pair && [uniformed(pair[0]), uniformed(pair[1], true)];
  const label = player
    ? `${[player.name.trim() || "New player", positionName(player.position)].filter(Boolean).join(", ")}, in the home uniform`
    : `Players in the home and road uniforms, ${colorName(colors.primary)} and ${colorName(colors.secondary)}`;
  const shows3D = canShow3D && wants3D;
  const face = player && looks.get(player.id)?.face;
  const uniforms = (
    <UniformPreview
      team={team}
      colors={colors}
      abbreviation={abbreviation}
      homeOnly={!!player}
      captions={!shows3D && !player}
    />
  );
  const drawing = face ? (
    <PlayerDrawing>
      <StillFace>
        <FacePicture $at={facePosition(face)} />
      </StillFace>
      {uniforms}
    </PlayerDrawing>
  ) : (
    uniforms
  );

  return (
    <StageFrame data-testid="team-stage">
      {shows3D ? (
        <UniformModel
          colors={colors}
          abbreviation={lettersOf(abbreviation)}
          logo={team}
          players={players ?? undefined}
          label={label}
          shot={player && shot}
        >
          {drawing}
        </UniformModel>
      ) : (
        <>
          {drawing}
          <PictureNote>
            {canShow3D ? (
              <GenerateBtn type="button" onClick={() => setWants3D(true)}>
                Show in 3D (about 2 MB)
              </GenerateBtn>
            ) : (
              "Drawn, because this device can’t show 3D."
            )}
          </PictureNote>
        </>
      )}
      {shows3D && !player && (
        <>
          <PictureCaption $side="left">Home</PictureCaption>
          <PictureCaption $side="right">Road</PictureCaption>
        </>
      )}
      {children}
    </StageFrame>
  );
};
