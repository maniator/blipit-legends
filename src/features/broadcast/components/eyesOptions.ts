import type { DefensivePosition } from "@feat/broadcast/field/geometry";
import type { EyesChoice, EyesRole } from "@feat/broadcast/renderer/eyes/roles";
import { DEFAULT_EYES, ROLE_NAMES } from "@feat/broadcast/renderer/eyes/roles";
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
export const nextEyes = (choice: EyesChoice): EyesChoice => {
  const index = choice.kind === "role" ? QUICK_EYES.indexOf(choice.role) : -1;
  return { kind: "role", role: QUICK_EYES[(index + 1) % QUICK_EYES.length]! };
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

/** The choice as it applies to this game: a player from another one is not here. */
export const eyesFor = (state: State, choice: EyesChoice | null): EyesChoice => {
  if (choice?.kind !== "player") return choice ?? DEFAULT_EYES;
  const { team, id } = choice;
  const known = [
    ...inOrder(state, team),
    ...(state.rosterPitchers?.[team] ?? []),
    ...(state.substitutedOut?.[team] ?? []),
  ];
  return known.includes(id) ? choice : DEFAULT_EYES;
};
