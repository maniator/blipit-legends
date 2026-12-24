import * as React from "react";

import {
  MAX_PLAYER_WEIGHT_KG,
  MIN_PLAYER_WEIGHT_KG,
  PLAYER_FACES,
  type PlayerLook,
} from "@blipit/league";

import { FieldHint, FieldLabel, MetaGroup, SelectInput, StatInput } from "./styles";
import { PlayerFields } from "./workspaceStyles";

type Props = {
  look: PlayerLook;
  onChange: (look: PlayerLook) => void;
};

type RangeProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
};

const Range: React.FunctionComponent<RangeProps> = ({ label, value, min, max, step, onChange }) => {
  const id = React.useId();
  return (
    <MetaGroup>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <StatInput
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id}>{value}</output>
    </MetaGroup>
  );
};

export const PlayerAppearance: React.FunctionComponent<Props> = ({ look, onChange }) => {
  const faceId = React.useId();
  const hasBakedBeard = PLAYER_FACES.find((face) => face.face === look.face)?.bearded;
  const set = (patch: Partial<PlayerLook>) => onChange({ ...look, ...patch });
  const setWeight = (enabled: boolean) => {
    if (enabled) {
      set({ weightKg: 85 });
    } else {
      const { weightKg: _weightKg, ...withoutWeight } = look;
      onChange(withoutWeight);
    }
  };
  const setShade = (field: "battingGloveShade" | "shoeShade", value: string) => {
    if (value !== "club" && value !== "black" && value !== "light")
      throw new Error(`Unknown equipment color: ${value}`);
    set({ [field]: value });
  };

  return (
    <details>
      <summary>Appearance and body</summary>
      <FieldHint>
        Changing height or setting weight can slightly affect power and speed in new games: taller
        or heavier favors power, shorter or lighter favors speed. The ratings above stay the same.
        Face, skin tone and equipment are cosmetic. Save the team to keep your changes.
      </FieldHint>
      <PlayerFields>
        <MetaGroup>
          <FieldLabel htmlFor={faceId}>Face</FieldLabel>
          <SelectInput
            id={faceId}
            value={look.face}
            onChange={(event) => {
              const face = event.target.value;
              const bearded = PLAYER_FACES.find((option) => option.face === face)?.bearded;
              set({ face, ...(bearded && { beard: { goatee: 0, full: 0, scruff: 0 } }) });
            }}
          >
            {PLAYER_FACES.map((face, index) => (
              <option key={face.face} value={face.face}>
                Face {index + 1}
                {face.bearded ? " (beard included)" : ""}
              </option>
            ))}
          </SelectInput>
        </MetaGroup>
        <Range
          label="Skin tone"
          value={look.tint}
          min={0.3}
          max={1.6}
          step={0.05}
          onChange={(tint) => set({ tint })}
        />
        <Range
          label="Height (cm)"
          value={look.height}
          min={160}
          max={215}
          step={1}
          onChange={(height) => set({ height, heightForGame: true })}
        />
        <Range
          label="Build"
          value={look.bulk}
          min={-1}
          max={1}
          step={0.05}
          onChange={(bulk) => set({ bulk })}
        />
        <Range
          label="Softness"
          value={look.softness}
          min={0}
          max={0.8}
          step={0.05}
          onChange={(softness) => set({ softness })}
        />
      </PlayerFields>
      <label>
        <input
          type="checkbox"
          checked={look.heightForGame === true}
          onChange={(event) => set({ heightForGame: event.target.checked })}
        />
        Use height in games
      </label>
      <label>
        <input
          type="checkbox"
          checked={look.weightKg !== undefined}
          onChange={(event) => setWeight(event.target.checked)}
        />
        Set weight
      </label>
      {look.weightKg !== undefined && (
        <Range
          label="Weight (kg)"
          value={look.weightKg}
          min={MIN_PLAYER_WEIGHT_KG}
          max={MAX_PLAYER_WEIGHT_KG}
          step={1}
          onChange={(weightKg) => set({ weightKg })}
        />
      )}
      {hasBakedBeard ? (
        <FieldHint>This face already has facial hair that cannot be removed.</FieldHint>
      ) : (
        <PlayerFields>
          {(["goatee", "full", "scruff"] as const).map((kind) => (
            <Range
              key={kind}
              label={kind === "full" ? "Full beard" : kind === "goatee" ? "Goatee" : "Scruff"}
              value={look.beard[kind]}
              min={0}
              max={1}
              step={0.05}
              onChange={(value) => set({ beard: { ...look.beard, [kind]: value } })}
            />
          ))}
        </PlayerFields>
      )}
      <PlayerFields>
        {(["highSocks", "longSleeves", "battingGloves"] as const).map((field) => (
          <label key={field}>
            <input
              type="checkbox"
              checked={look[field]}
              onChange={(event) => set({ [field]: event.target.checked })}
            />
            {field === "highSocks"
              ? "High socks"
              : field === "longSleeves"
                ? "Long sleeves"
                : "Batting gloves"}
          </label>
        ))}
        {(["battingGloveShade", "shoeShade"] as const).map((field) => (
          <MetaGroup key={field}>
            <FieldLabel htmlFor={`${faceId}-${field}`}>
              {field === "shoeShade" ? "Shoes" : "Batting gloves color"}
            </FieldLabel>
            <SelectInput
              id={`${faceId}-${field}`}
              value={look[field]}
              onChange={(event) => setShade(field, event.target.value)}
            >
              <option value="club">Team color</option>
              <option value="black">Black</option>
              <option value="light">Light</option>
            </SelectInput>
          </MetaGroup>
        ))}
        {(["gloveColor", "batColor"] as const).map((field) => (
          <MetaGroup key={field}>
            <FieldLabel htmlFor={`${faceId}-${field}`}>
              {field === "gloveColor" ? "Fielding glove color" : "Bat color"}
            </FieldLabel>
            <input
              id={`${faceId}-${field}`}
              type="color"
              value={look[field]}
              onChange={(event) => set({ [field]: event.target.value })}
            />
          </MetaGroup>
        ))}
      </PlayerFields>
    </details>
  );
};
