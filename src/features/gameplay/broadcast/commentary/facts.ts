import { resolveGameMatchup, resolveGamePlayer } from "@feat/gameplay/context/rosterSelectors";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";

import { fnv1a } from "@storage/hash";
import type { TeamWithRoster } from "@storage/types";

import { playTransition } from "../model/play";
import { cleanName, spokenName } from "./pronunciation";

export interface CommentaryOptions {
  pronunciations?: ReadonlyMap<string, string>;
  recorded?: boolean;
  /** A device without any listed speech voices can still call radio results. */
  noDeviceVoices?: boolean;
  style?: "tv" | "radio";
  /** A command that arrived while autoplay was paused. */
  explicit?: boolean;
  speed: number;
  rosters?: readonly (TeamWithRoster | null)[];
}

const numbers = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const ordinals = [
  "",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
];
export const number = (value: number): string => numbers[value] ?? String(value);
export const ordinal = (value: number): string => {
  const suffix = [11, 12, 13].includes(value % 100)
    ? "th"
    : (["th", "st", "nd", "rd"][value % 10] ?? "th");
  return ordinals[value] ?? `${value}${suffix}`;
};

const label = (name?: string) => {
  const text = name?.trim().replace(/\s+/g, " ");
  return text && text.length <= 56 && !/^(?:custom:|ct_|Unknown Team$)/i.test(text)
    ? text
    : undefined;
};

/** All identities come from the pre-play lineup. A third out may already have
 * changed the active side, and a hit may already have advanced the order. */
export function commentaryFacts(
  event: SimulationEvent,
  { rosters = [], pronunciations }: CommentaryOptions,
) {
  const { before, after, outcome } = event;
  const batting = before.atBat;
  const fielding = batting === 0 ? 1 : 0;
  const { batterId, pitcherId } = resolveGameMatchup(before);
  const roster = (side: 0 | 1) => rosters.find((doc) => doc?.id === before.teams[side]);
  const team = (side: 0 | 1) => {
    const doc = roster(side);
    const name =
      label(before.teamLabels[side]) ??
      (doc && label([doc.city, doc.name].filter(Boolean).join(" ")));
    if (!name) return side === 0 ? "The visitors" : "The hosts";
    return pronunciations?.get(cleanName(name)) ?? name;
  };
  const player = (side: 0 | 1, id: string) => {
    const name = label(resolveGamePlayer(before, side, id, roster(side)).name);
    if (!name || name === id) return undefined;
    // Legacy generated rosters use position labels instead of proper names.
    return /^(?:Catcher|Shortstop|\w+ (?:Baseman|Fielder)|Designated Hitter|Starting Pitcher)$/.test(
      name,
    )
      ? `the ${name.toLowerCase()}`
      : spokenName(name, pronunciations);
  };
  // Deliberately exclude sequence, gameInstanceId and simulation RNG. Saved
  // games get the same words on the same pitch after a restore.
  const variation =
    parseInt(fnv1a(`${before.teams.join(":")}:${before.inning}:${batting}:${outcome.kind}`), 16) +
    after.pitchKey;
  const pick = <T>(...choices: T[]) => choices[variation % choices.length];
  const runs = after.score[batting] - before.score[batting];
  return {
    before,
    after,
    outcome,
    batting,
    fielding,
    batterId,
    pitcherId,
    team,
    player,
    pick,
    runs,
    batter: player(batting, batterId) ?? "the batter",
    pitcher: player(fielding, pitcherId) ?? "the pitcher",
    full: after.balls === 3 && after.strikes === 2,
    ...playTransition(before, after),
  } as const;
}

export type Facts = ReturnType<typeof commentaryFacts>;
