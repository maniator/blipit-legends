import {
  resolveEffectiveBatterSide,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "@feat/gameplay/context/handednessMatchup";
import type { State } from "@feat/gameplay/context/index";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

const LINEUP_SIZE = 9;
const BATTERS_IN_A_SHORT_INNING = 3;

/** Which side the next three batters hit from, for example "left, right, right". */
export const describeDueUpSides = (state: State): string => {
  const batting = state.atBat;
  const pitching = (1 - batting) as 0 | 1;
  const pitcherId = state.rosterPitchers?.[pitching]?.[state.activePitcherIdx?.[pitching] ?? 0];
  const pitcherHand = pitcherId
    ? resolvePitcherHandedness(state.handednessByTeam?.[pitching]?.[pitcherId], pitcherId)
    : "R";
  return Array.from({ length: BATTERS_IN_A_SHORT_INNING }, (_, ahead) => {
    const slot = (state.batterIndex[batting] + ahead) % LINEUP_SIZE;
    const batterId = resolveBatterPlayerId(state, batting, slot);
    const hand = resolvePlayerHandedness(state.handednessByTeam?.[batting]?.[batterId], batterId);
    return resolveEffectiveBatterSide(hand, pitcherHand) === "L" ? "left" : "right";
  }).join(", ");
};
