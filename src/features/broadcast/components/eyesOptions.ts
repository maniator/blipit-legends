import type { DefensivePosition } from "@blipit/scene3d/field/geometry";
import type { EyesChoice, EyesRole } from "@blipit/scene3d/renderer/eyes/roles";
import { DEFAULT_EYES, ROLE_NAMES } from "@blipit/scene3d/renderer/eyes/roles";
import { defenseOf } from "@feat/broadcast/timeline/cast";
import type { State } from "@feat/gameplay/context/index";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import { playerName } from "./gameFacts";

/** Who can be watched through, in words. No rendering. */

const POSITIONS: readonly DefensivePosition[] = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"]; // prettier-ignore
const UMPIRES = { plate: "ump_plate", first: "ump_first", second: "ump_second", third: "ump_third" } as const; // prettier-ignore

/** One press away, and what the C key goes through. */
export const QUICK_EYES: readonly EyesRole[] = ["batter", "P", "C", "ump_plate", "runner"];

/** For lists, which only take text. */
export const eyesKey = (choice: EyesChoice): string =>
  choice.kind === "role" ? choice.role : `player:${choice.team}:${choice.id}`;

/** The next of the quick choices, and the first one after anybody else. */
export const nextEyes = (state: State, choice: EyesChoice): EyesChoice => {
  // With nobody on base the runner's view is the batter's, and the key would seem to do nothing.
  const occupied = state.baseLayout.some(Boolean);
  const quick = QUICK_EYES.filter((role) => role !== "runner" || occupied);
  const index = choice.kind === "role" ? quick.indexOf(choice.role) : -1;
  return { kind: "role", role: quick[(index + 1) % quick.length]! };
};

export interface EyesGroup {
  label: string;
  options: { key: string; label: string; choice: EyesChoice }[];
}

const inOrder = (state: State, team: 0 | 1): string[] =>
  Array.from({ length: 9 }, (_, slot) => resolveBatterPlayerId(state, team, slot));

const playersOf = (state: State, team: 0 | 1): EyesGroup => {
  const defense = Object.entries(defenseOf(state, team));
  const pitcher = defense.find(([position]) => position === "P")?.[1];
  const ids = [...new Set([...(pitcher ? [pitcher] : []), ...inOrder(state, team)])];
  return {
    label: state.teamLabels?.[team] ?? state.teams[team],
    options: ids.map((id) => {
      const position = defense.find(([, who]) => who === id)?.[0] ?? "DH";
      const choice: EyesChoice = { kind: "player", team, id };
      return { key: eyesKey(choice), label: `${playerName(state, team, id)}, ${position}`, choice };
    }),
  };
};

/** Everybody there is to choose from: by what they do, by name, and the umpires. */
export const eyesGroups = (state: State): EyesGroup[] => {
  const role = (value: EyesRole, label = ROLE_NAMES[value]) => ({
    key: value,
    label,
    choice: { kind: "role", role: value } as EyesChoice,
  });
  return [
    {
      label: "Whoever is playing",
      options: [role("batter"), role("runner"), ...POSITIONS.map((position) => role(position))],
    },
    playersOf(state, 0),
    playersOf(state, 1),
    {
      label: "Umpires",
      options: (Object.keys(UMPIRES) as (keyof typeof UMPIRES)[]).map((base) => {
        const name = state.umpires?.[base]?.name;
        const post = ROLE_NAMES[UMPIRES[base]];
        return role(UMPIRES[base], name ? `${name}, ${post.toLowerCase()}` : post);
      }),
    },
  ];
};

/** Whether this player is in the game right now. */
export const isPlaying = (state: State, choice: EyesChoice): boolean =>
  choice.kind === "player" &&
  playersOf(state, choice.team).options.some(({ key }) => key === eyesKey(choice));

/** The choice as it applies to this game: a player who is not in it leaves the batter. */
export const eyesFor = (state: State, choice: EyesChoice | null): EyesChoice =>
  choice?.kind === "player" && !isPlaying(state, choice) ? DEFAULT_EYES : (choice ?? DEFAULT_EYES);

/** Who that is, for the picture itself. */
export const eyesName = (state: State, choice: EyesChoice): string =>
  choice.kind === "role" ? ROLE_NAMES[choice.role] : playerName(state, choice.team, choice.id);
