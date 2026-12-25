import * as React from "react";

import type { EyesChoice } from "@blipit/scene3d/renderer/eyes/roles";
import { ROLE_NAMES } from "@blipit/scene3d/renderer/eyes/roles";
import type { State } from "@feat/gameplay/context/index";

import { eyesFor, eyesGroups, eyesKey, QUICK_EYES } from "../eyesOptions";
import { Favorites, Hint, Sections } from "../SeatPicker/styles";
import { QuietButton, SelectBox, TextButton } from "../shared.styles";

type Props = {
  state: State;
  eyes: EyesChoice | null;
  onChoose: (eyes: EyesChoice) => void;
};

/** Whose eyes to watch through: somebody by what they do, or one player all game. */
const EyesPicker: React.FunctionComponent<Props> = ({ state, eyes, onChoose }) => {
  const choice = eyesFor(state, eyes);
  const key = eyesKey(choice);
  const groups = eyesGroups(state);
  const everybody = groups.flatMap(({ options }) => options);
  return (
    <div data-testid="eyes-picker">
      <Favorites aria-label="Quick choices" role="group">
        {QUICK_EYES.map((role) => {
          const chosen = key === role;
          const Quick = chosen ? TextButton : QuietButton;
          return (
            <Quick
              key={role}
              type="button"
              aria-pressed={chosen}
              onClick={(e) => {
                e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "center" });
                onChoose({ kind: "role", role });
              }}
            >
              {ROLE_NAMES[role]}
            </Quick>
          );
        })}
      </Favorites>
      <Sections>
        <SelectBox
          value={everybody.some((one) => one.key === key) ? key : ""}
          onChange={(e) => {
            const chosen = everybody.find((one) => one.key === e.target.value);
            if (chosen) onChoose(chosen.choice);
          }}
          aria-label="Player or umpire"
        >
          <option value="" disabled hidden>
            Choose a player or umpire
          </option>
          {groups.map(({ label, options }) => (
            <optgroup key={label} label={label}>
              {options.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        </SelectBox>
      </Sections>
      <Hint>
        {choice.kind === "player"
          ? "You stay with this player at bat, on base and in the field. On the bench you watch from the dugout, and if somebody comes in for them, you go on with the new player."
          : choice.role === "runner"
            ? "The runner closest to home. With nobody on base, you see what the batter sees."
            : choice.role.startsWith("ump_")
              ? "You see every call the way this umpire does."
              : "Always whoever has this job right now, for either team."}
      </Hint>
      <Hint>
        You hear the ballpark, and the announcers only if you turn them on in Settings. The view
        stays on what they look at. To look around yourself, take a seat in the park.
      </Hint>
    </div>
  );
};

export default EyesPicker;
