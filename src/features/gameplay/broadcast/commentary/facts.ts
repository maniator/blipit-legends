import {
  resolveGameMatchup,
  resolveGamePlayer,
  resolveGameSlotPosition,
} from "@feat/gameplay/context/rosterSelectors";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";

import { fnv1a } from "@storage/hash";
import type { TeamWithRoster } from "@storage/types";

import { playTransition } from "../model/play";
import type { CommentaryHistory } from "./history";
import { namedPlayer, positionName, rosterNumber } from "./identity";
import { cleanName } from "./pronunciation";
import type { Conversation } from "./types";

export interface CommentaryOptions {
  /** A live changeover shot will announce the inning break separately. */
  directedBreak?: boolean;
  history?: CommentaryHistory;
  conversation?: Conversation;
  pronunciations?: ReadonlyMap<string, string>;
  recorded?: boolean;
  /** A device without any listed speech voices can still call radio results. */
  noDeviceVoices?: boolean;
  /** Keep a score reply available when only the analyst is on air. */
  leadMuted?: boolean;
  analystMuted?: boolean;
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
  { rosters = [], pronunciations, history }: CommentaryOptions,
) {
  const { before, after, outcome } = event;
  const batting = before.atBat;
  const fielding = batting === 0 ? 1 : 0;
  const { batterId, pitcherId } = resolveGameMatchup(before);
  const roster = (side: 0 | 1) => rosters.find((doc) => doc?.id === before.teams[side]);
  const teamName = (side: 0 | 1) => {
    const doc = roster(side);
    const name =
      label(before.teamLabels[side]) ??
      (doc && label([doc.city, doc.name].filter(Boolean).join(" ")));
    if (!name) return;
    return pronunciations?.get(cleanName(name)) ?? name;
  };
  const team = (side: 0 | 1) => teamName(side) ?? (side === 0 ? "The visitors" : "The hosts");
  const metadata = (side: 0 | 1, id: string) => resolveGamePlayer(before, side, id, roster(side));
  const player = (side: 0 | 1, id: string) =>
    namedPlayer(label(metadata(side, id).name), id, pronunciations);
  const jersey = (side: 0 | 1, id: string) => rosterNumber(metadata(side, id).jerseyNumber);
  const position = (side: 0 | 1, id: string, state = before) => {
    const slot = state.lineupOrder[side].indexOf(id);
    if (slot < 0) return;
    return positionName(resolveGameSlotPosition(state, side, slot, roster(side), id));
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
    teamName,
    player,
    jersey,
    position,
    history: history?.gameId === before.gameInstanceId ? history : undefined,
    pick,
    runs,
    batter: player(batting, batterId) ?? "the batter",
    pitcher: player(fielding, pitcherId) ?? "the pitcher",
    full: after.balls === 3 && after.strikes === 2,
    ...playTransition(before, after),
  } as const;
}

export type Facts = ReturnType<typeof commentaryFacts>;
