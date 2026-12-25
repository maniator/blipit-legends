import * as React from "react";

import type { PlayerLook } from "@blipit/league";
import { CM_PER_INCH, KG_PER_POUND, playerWeightKg } from "@shared/utils/playerMeasurements";

import { RangeRow, SwatchesRow } from "./controls";
import {
  ControlLabel,
  ControlNote,
  ControlRow,
  ControlValue,
  StepperButton,
} from "./controlStyles";
import { skinColor } from "./faceCatalog";

type Props = { look: PlayerLook; onChange: (look: PlayerLook) => void };

/** 5 feet 3 to 7 feet 1. */
const MIN_INCHES = 63;
const MAX_INCHES = 85;
/** A saved look goes no higher, which is a little under 7 feet 1. */
const MAX_HEIGHT_CM = 215;

const TINTS = [
  { tint: 0.5, label: "Much darker than the picture" },
  { tint: 0.7, label: "Darker than the picture" },
  { tint: 0.85, label: "A little darker than the picture" },
  { tint: 1, label: "As in the picture" },
  { tint: 1.2, label: "Lighter than the picture" },
  { tint: 1.45, label: "Much lighter than the picture" },
] as const;

const buildWords = (bulk: number): string => {
  if (bulk < -0.5) return "Very slim";
  if (bulk < -0.15) return "Slim";
  if (bulk <= 0.15) return "Medium";
  if (bulk <= 0.5) return "Broad";
  return "Very broad";
};

const muscleWords = (softness: number): string => {
  if (softness < 0.2) return "Muscular";
  if (softness < 0.6) return "In between";
  return "Soft";
};

/** How tall and how broad somebody is, and their skin. The weight follows. */
export const BodyPanel: React.FunctionComponent<Props> = ({ look, onChange }) => {
  const set = (patch: Partial<PlayerLook>) => onChange({ ...look, ...patch });
  const inches = Math.round(look.height / CM_PER_INCH);
  const feetAndInches = `${Math.floor(inches / 12)}'${inches % 12}"`;
  const grow = (by: 1 | -1) =>
    set({ height: Math.min(MAX_HEIGHT_CM, Number(((inches + by) * CM_PER_INCH).toFixed(2))) });
  const weightKg = playerWeightKg(look);
  // A look can have any tint, and the nearest swatch stands for it.
  const nearest = TINTS.reduce((a, b) =>
    Math.abs(b.tint - look.tint) < Math.abs(a.tint - look.tint) ? b : a,
  );

  return (
    <>
      <ControlRow role="group" aria-label="Height">
        <ControlLabel as="span">Height</ControlLabel>
        <StepperButton
          type="button"
          aria-label="Shorter"
          disabled={inches <= MIN_INCHES}
          onClick={() => grow(-1)}
        >
          −
        </StepperButton>
        <strong role="status" data-testid="player-height">
          {feetAndInches}
        </strong>
        <StepperButton
          type="button"
          aria-label="Taller"
          disabled={inches >= MAX_INCHES}
          onClick={() => grow(1)}
        >
          +
        </StepperButton>
        <ControlValue as="span" style={{ flex: 1 }}>
          {weightKg !== undefined && `About ${Math.round(weightKg / KG_PER_POUND)} lb`}
        </ControlValue>
      </ControlRow>
      <RangeRow
        label="Build"
        value={look.bulk}
        min={-1}
        max={1}
        step={0.05}
        describe={buildWords}
        onChange={(bulk) => set({ bulk })}
      />
      <RangeRow
        label="Muscle"
        value={Number((0.8 - look.softness).toFixed(2))}
        min={0}
        max={0.8}
        step={0.05}
        describe={(muscle) => muscleWords(0.8 - muscle)}
        onChange={(muscle) => set({ softness: Number((0.8 - muscle).toFixed(2)) })}
      />
      <SwatchesRow
        label="Skin"
        value={`${nearest.tint}`}
        options={TINTS.map(({ tint, label }) => ({
          value: `${tint}`,
          label,
          color: skinColor(look.face, tint),
        }))}
        onChange={(tint) => set({ tint: Number(tint) })}
      />
      <ControlNote>
        Size changes power and speed a little. Skin doesn’t change anything.
      </ControlNote>
    </>
  );
};
