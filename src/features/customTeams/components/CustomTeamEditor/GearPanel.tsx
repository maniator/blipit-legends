import * as React from "react";

import type { KitShade, PlayerLook } from "@blipit/league";

import { ChoiceRow, SwatchesRow } from "./controls";
import { ControlRow, Toggle, ToggleTrack } from "./controlStyles";

/** The gear that is being changed, for the picture to show it. */
export type GearInView = "legs" | "sleeves" | "glove" | "bat";

type Props = {
  look: PlayerLook;
  onChange: (look: PlayerLook, shows: GearInView) => void;
};

const SHADES: readonly { value: KitShade; label: string }[] = [
  { value: "club", label: "Team" },
  { value: "black", label: "Black" },
  { value: "light", label: "Light" },
];

/** The leathers and woods that new players are drawn with. */
const LEATHERS = [
  { value: "#9a5a2c", label: "Tan" },
  { value: "#7a4021", label: "Brown" },
  { value: "#b27a43", label: "Honey" },
  { value: "#33241c", label: "Black" },
  { value: "#5b2d1a", label: "Dark brown" },
].map((option) => ({ ...option, color: option.value }));
const WOODS = [
  { value: "#c79a63", label: "Light" },
  { value: "#b98550", label: "Natural" },
  { value: "#3a2418", label: "Dark" },
  { value: "#1d1715", label: "Black" },
  { value: "#8c4a2a", label: "Red brown" },
].map((option) => ({ ...option, color: option.value }));

const TOGGLES = [
  { field: "highSocks", label: "High socks", shows: "legs" },
  { field: "longSleeves", label: "Long sleeves", shows: "sleeves" },
] as const;

/** What a player wears and holds. The picture moves to whatever is changed. */
export const GearPanel: React.FunctionComponent<Props> = ({ look, onChange }) => {
  const set = (patch: Partial<PlayerLook>, shows: GearInView) =>
    onChange({ ...look, ...patch }, shows);
  return (
    <>
      <ControlRow>
        {TOGGLES.map(({ field, label, shows }) => (
          <Toggle key={field}>
            <input
              type="checkbox"
              role="switch"
              checked={look[field]}
              onChange={(event) => set({ [field]: event.target.checked }, shows)}
            />
            {label}
            <ToggleTrack />
          </Toggle>
        ))}
      </ControlRow>
      <ChoiceRow<KitShade | "none">
        label="Batting gloves"
        value={look.battingGloves ? look.battingGloveShade : "none"}
        options={[{ value: "none", label: "None" }, ...SHADES]}
        onChange={(shade) =>
          set(
            shade === "none"
              ? { battingGloves: false }
              : { battingGloves: true, battingGloveShade: shade },
            "bat",
          )
        }
      />
      <ChoiceRow
        label="Shoes"
        value={look.shoeShade}
        options={SHADES}
        onChange={(shoeShade) => set({ shoeShade }, "legs")}
      />
      <SwatchesRow
        label="Glove"
        value={look.gloveColor}
        options={LEATHERS}
        onChange={(gloveColor) => set({ gloveColor }, "glove")}
        anyColor
      />
      <SwatchesRow
        label="Bat"
        value={look.batColor}
        options={WOODS}
        onChange={(batColor) => set({ batColor }, "bat")}
        anyColor
      />
    </>
  );
};
