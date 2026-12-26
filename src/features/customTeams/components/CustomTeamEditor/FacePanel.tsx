import * as React from "react";

import { PLAYER_FACES, type PlayerLook } from "@blipit/league";
import Icon from "@shared/components/Icon";

import { FaceGrid, FaceOption, FacePicture, Tick, WornBy } from "./controlStyles";
import { facePosition, faceWords } from "./faceCatalog";
import { SrOnly } from "./workspaceStyles";

/** A teammate, to say who has a face already. */
export type FaceWearer = { name: string; number?: number };

type Props = {
  look: PlayerLook;
  /** The first teammate with each face. */
  wearers: ReadonlyMap<string, FaceWearer>;
  onChange: (look: PlayerLook) => void;
};

const labelOf = (face: string, at: number, wearer: FaceWearer | undefined): string =>
  [`Face ${at + 1}. ${faceWords(face)}`, wearer && `${wearer.name} has it too`]
    .filter(Boolean)
    .join(". ");

/** Every face there is, at once. A number says which teammate has that face. */
export const FacePanel: React.FunctionComponent<Props> = ({ look, wearers, onChange }) => {
  const name = React.useId();
  return (
    <FaceGrid data-testid="face-grid">
      <SrOnly as="legend">Face</SrOnly>
      {PLAYER_FACES.map(({ face }, at) => {
        const wearer = wearers.get(face);
        return (
          <FaceOption key={face}>
            <input
              type="radio"
              name={name}
              value={face}
              checked={face === look.face}
              aria-label={labelOf(face, at, wearer)}
              onChange={() => onChange({ ...look, face })}
              data-testid={`face-${face}`}
            />
            <FacePicture $at={facePosition(face)} />
            {wearer?.number !== undefined && <WornBy aria-hidden="true">#{wearer.number}</WornBy>}
            <Tick>
              <Icon name="check" size={14} />
            </Tick>
          </FaceOption>
        );
      })}
    </FaceGrid>
  );
};
