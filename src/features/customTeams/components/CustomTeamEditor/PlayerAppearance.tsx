import * as React from "react";

import {
  MAX_PLAYER_WEIGHT_KG,
  MIN_PLAYER_WEIGHT_KG,
  PLAYER_FACES,
  type PlayerLook,
} from "@blipit/league";
import { CM_PER_INCH, defaultPlayerWeightLb, KG_PER_POUND } from "@shared/utils/playerMeasurements";

import {
  FieldHint,
  FieldLabel,
  GenerateBtn,
  MetaGroup,
  SelectInput,
  StatInput,
  TextInput,
} from "./styles";
import { PlayerFields } from "./workspaceStyles";

type Props = {
  look: PlayerLook;
  onChange: (look: PlayerLook) => void;
  onSay: (message: string) => void;
};

const MIN_HEIGHT_INCHES = 63;
const MAX_HEIGHT_INCHES = 85;
const MIN_WEIGHT_LB = Math.round(MIN_PLAYER_WEIGHT_KG / KG_PER_POUND);
const MAX_WEIGHT_LB = Math.round(MAX_PLAYER_WEIGHT_KG / KG_PER_POUND);

type RangeProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  describe: (value: number) => string;
};

const Range: React.FunctionComponent<RangeProps> = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
  describe,
}) => {
  const id = React.useId();
  const description = describe(value);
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
        aria-valuetext={description}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id}>{description}</output>
    </MetaGroup>
  );
};

const complexionDescription = (tint: number): string => {
  if (tint < 0.65) return "Much darker than original";
  if (tint < 0.975) return "Darker than original";
  if (tint <= 1.025) return "Original complexion";
  if (tint <= 1.35) return "Lighter than original";
  return "Much lighter than original";
};

const buildDescription = (bulk: number): string => {
  if (bulk < -0.5) return "Much slimmer";
  if (bulk < -0.15) return "Slimmer";
  if (bulk <= 0.15) return "Medium";
  if (bulk <= 0.5) return "Broader";
  return "Much broader";
};

const softnessDescription = (softness: number): string => {
  if (softness < 0.2) return "More defined";
  if (softness < 0.6) return "In between";
  return "Softer";
};

const facialHairDescription = (amount: number): string => {
  if (amount === 0) return "None";
  if (amount < 0.35) return "Light";
  if (amount < 0.7) return "Medium";
  return "Heavy";
};

export const PlayerAppearance: React.FunctionComponent<Props> = ({ look, onChange, onSay }) => {
  const faceId = React.useId();
  const feetId = React.useId();
  const inchesId = React.useId();
  const weightId = React.useId();
  const faceIndex = PLAYER_FACES.findIndex((face) => face.face === look.face);
  const hasBakedBeard = PLAYER_FACES.find((face) => face.face === look.face)?.bearded;
  const set = (patch: Partial<PlayerLook>) => onChange({ ...look, ...patch });
  const heightInches = Math.round(look.height / CM_PER_INCH);
  const feet = Math.floor(heightInches / 12);
  const inches = heightInches % 12;
  const pounds =
    look.weightKg === undefined
      ? defaultPlayerWeightLb(look.height)
      : Math.round(look.weightKg / KG_PER_POUND);
  const [weightText, setWeightText] = React.useState(`${pounds}`);
  const [feetText, setFeetText] = React.useState(`${feet}`);
  const [inchesText, setInchesText] = React.useState(`${inches}`);
  const validHeight = (feetValue: string, inchesValue: string) => {
    const total = Number(feetValue) * 12 + Number(inchesValue);
    return (
      /^[5-7]$/.test(feetValue) &&
      /^\d{1,2}$/.test(inchesValue) &&
      Number(inchesValue) <= 11 &&
      total >= MIN_HEIGHT_INCHES &&
      total <= MAX_HEIGHT_INCHES
    );
  };
  const heightIsValid = validHeight(feetText, inchesText);
  const weightIsValid = (value: string) =>
    /^\d+$/.test(value) && Number(value) >= MIN_WEIGHT_LB && Number(value) <= MAX_WEIGHT_LB;
  React.useEffect(() => setWeightText(`${pounds}`), [pounds]);
  React.useEffect(() => setFeetText(`${feet}`), [feet]);
  React.useEffect(() => setInchesText(`${inches}`), [inches]);
  const setHeight = (heightInInches: number) =>
    set({ height: Math.min(215, heightInInches * CM_PER_INCH) });
  const changeHeight = (nextFeet: string, nextInches: string) => {
    if (validHeight(nextFeet, nextInches)) setHeight(Number(nextFeet) * 12 + Number(nextInches));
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
        Height and weight can slightly affect power and speed in new games: taller or heavier favors
        power, shorter or lighter favors speed. The ratings above stay the same. Face, skin tone and
        equipment are cosmetic. Save the team to keep your changes.
      </FieldHint>
      <PlayerFields>
        <MetaGroup role="group" aria-labelledby={faceId}>
          <FieldLabel as="span" id={faceId}>
            Face
          </FieldLabel>
          <div>
            <GenerateBtn
              type="button"
              onClick={() =>
                set({
                  face: PLAYER_FACES[(faceIndex + PLAYER_FACES.length - 1) % PLAYER_FACES.length]
                    .face,
                })
              }
            >
              Previous face
            </GenerateBtn>{" "}
            <GenerateBtn
              type="button"
              onClick={() =>
                set({ face: PLAYER_FACES[(faceIndex + 1) % PLAYER_FACES.length].face })
              }
            >
              Next face
            </GenerateBtn>
          </div>
          <span role="status">
            {faceIndex + 1} of {PLAYER_FACES.length}
            {hasBakedBeard ? ", facial hair included" : ""}
          </span>
        </MetaGroup>
        <Range
          label="Complexion adjustment"
          value={look.tint}
          min={0.3}
          max={1.6}
          step={0.05}
          onChange={(tint) => set({ tint })}
          describe={complexionDescription}
        />
      </PlayerFields>
      <PlayerFields
        role="group"
        aria-label="Height and weight"
        onBlur={(event) => {
          if (event.currentTarget.contains(event.relatedTarget) || heightIsValid) return;
          setFeetText(`${feet}`);
          setInchesText(`${inches}`);
          onSay(
            "Height must be between 5 feet 3 inches and 7 feet 1 inch. The previous height was kept.",
          );
        }}
      >
        <MetaGroup>
          <FieldLabel htmlFor={feetId}>Height (feet)</FieldLabel>
          <TextInput
            id={feetId}
            type="number"
            inputMode="numeric"
            min={5}
            max={7}
            step={1}
            value={feetText}
            aria-invalid={!heightIsValid}
            aria-describedby={!heightIsValid ? `${feetId}-error` : undefined}
            onChange={(event) => {
              const value = event.target.value;
              setFeetText(value);
              changeHeight(value, inchesText);
            }}
          />
        </MetaGroup>
        <MetaGroup>
          <FieldLabel htmlFor={inchesId}>Height (inches)</FieldLabel>
          <TextInput
            id={inchesId}
            type="number"
            inputMode="numeric"
            min={0}
            max={11}
            step={1}
            value={inchesText}
            aria-invalid={!heightIsValid}
            aria-describedby={!heightIsValid ? `${feetId}-error` : undefined}
            onChange={(event) => {
              const value = event.target.value;
              setInchesText(value);
              changeHeight(feetText, value);
            }}
          />
        </MetaGroup>
        {!heightIsValid && (
          <FieldHint id={`${feetId}-error`}>Enter a height from 5 ft 3 in to 7 ft 1 in.</FieldHint>
        )}
        <MetaGroup>
          <FieldLabel htmlFor={weightId}>Weight (lb)</FieldLabel>
          <TextInput
            id={weightId}
            type="number"
            inputMode="numeric"
            min={MIN_WEIGHT_LB}
            max={MAX_WEIGHT_LB}
            step={1}
            value={weightText}
            aria-invalid={!weightIsValid(weightText)}
            aria-describedby={
              [
                !weightIsValid(weightText) ? `${weightId}-error` : "",
                look.weightKg === undefined ? `${weightId}-estimate` : "",
              ]
                .filter(Boolean)
                .join(" ") || undefined
            }
            onChange={(event) => {
              const value = event.target.value;
              setWeightText(value);
              if (weightIsValid(value))
                set({
                  weightKg: Math.min(
                    MAX_PLAYER_WEIGHT_KG,
                    Math.max(MIN_PLAYER_WEIGHT_KG, Number(value) * KG_PER_POUND),
                  ),
                });
            }}
            onBlur={() => {
              if (!weightIsValid(weightText)) {
                setWeightText(`${pounds}`);
                onSay(
                  `Weight must be between ${MIN_WEIGHT_LB} and ${MAX_WEIGHT_LB} pounds. The previous weight was kept.`,
                );
              }
            }}
          />
          {!weightIsValid(weightText) && (
            <FieldHint id={`${weightId}-error`}>
              Enter a whole number from {MIN_WEIGHT_LB} to {MAX_WEIGHT_LB} lb.
            </FieldHint>
          )}
          {look.weightKg === undefined && (
            <FieldHint id={`${weightId}-estimate`}>
              Estimated from height until you set it.
            </FieldHint>
          )}
        </MetaGroup>
      </PlayerFields>
      <PlayerFields>
        <Range
          label="Build"
          value={look.bulk}
          min={-1}
          max={1}
          step={0.05}
          onChange={(bulk) => set({ bulk })}
          describe={buildDescription}
        />
        <Range
          label="Softness"
          value={look.softness}
          min={0}
          max={0.8}
          step={0.05}
          onChange={(softness) => set({ softness })}
          describe={softnessDescription}
        />
      </PlayerFields>
      <FieldHint>
        Build changes body width: move left for a slimmer shape or right for a broader one. Softness
        changes how defined or soft that shape looks. Both are visual adjustments on top of height
        and weight.
      </FieldHint>
      <FieldHint>
        Move complexion left for darker or right for lighter. It adjusts the selected photo,
        including its hair. Hair and eyes come with the chosen face.
      </FieldHint>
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
              describe={facialHairDescription}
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
