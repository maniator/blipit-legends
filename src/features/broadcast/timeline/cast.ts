import type { DefensivePosition } from "@blipit/scene3d/field/geometry";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import {
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "@feat/gameplay/context/handednessMatchup";
import type { State } from "@feat/gameplay/context/index";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

const FIELD_ORDER = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"] as const;

export type Defense = Record<DefensivePosition, string | null>;

/** Who is standing at each position, from the lineup's own slot assignments. */
export const defenseOf = (state: State, team: 0 | 1): Defense => {
  const lineup = Array.from({ length: 9 }, (_, i) => resolveBatterPlayerId(state, team, i));
  const positions = lineup.map(
    (id, i) =>
      state.lineupPositions?.[team]?.[i] || state.playerOverrides?.[team]?.[id]?.position || "",
  );
  const used = new Set<number>();
  const defense = {
    P: state.rosterPitchers?.[team]?.[state.activePitcherIdx?.[team] ?? 0] ?? null,
  } as Defense;
  for (const pos of FIELD_ORDER) {
    const slot = positions.findIndex((p, i) => p === pos && !used.has(i));
    if (slot >= 0) {
      used.add(slot);
      defense[pos] = lineup[slot];
    }
  }
  // Older saves carry no positions: fill the gaps in batting order so nobody is missing.
  for (const pos of FIELD_ORDER) {
    if (defense[pos]) continue;
    const slot = lineup.findIndex((_, i) => !used.has(i) && positions[i] !== "DH");
    const fallback = slot >= 0 ? slot : lineup.findIndex((_, i) => !used.has(i));
    used.add(fallback);
    defense[pos] = lineup[fallback] ?? null;
  }
  return defense;
};

/** Pitcher's arm, as the simulator resolves it for matchups. */
export const pitchingHand = (state: State, team: 0 | 1, id: string | null): "L" | "R" =>
  id ? resolvePitcherHandedness(state.handednessByTeam?.[team]?.[id], id) : "R";

/** Switch hitters take the side opposite the pitcher's arm. */
export const battingSide = (state: State, batterId: string): "L" | "R" => {
  const team = state.atBat;
  const hand = resolvePlayerHandedness(state.handednessByTeam?.[team]?.[batterId], batterId);
  if (hand !== "S") return hand;
  const defense = (1 - team) as 0 | 1;
  const pitcher = state.rosterPitchers?.[defense]?.[state.activePitcherIdx?.[defense] ?? 0] ?? null;
  return pitchingHand(state, defense, pitcher) === "R" ? "L" : "R";
};

/** What a hitter wears on the head: right-handed ones stand with the left ear to the pitcher. */
export const helmetOf = (
  state: State,
  playerId: string | null,
): Pick<ActorTrack["equipment"], "head" | "earFlap"> => ({
  head: "helmet",
  earFlap: playerId && battingSide(state, playerId) === "L" ? "r" : "l",
});

/** Fielding arm is not recorded, so most throw right and the infield left side always does. */
export const throwingHand = (id: string | null, position: DefensivePosition): "L" | "R" => {
  const rightOnly = ["C", "2B", "3B", "SS"].includes(position);
  return !rightOnly && cosmeticFor(`throws:${id ?? position}`).chance(0.2) ? "L" : "R";
};
