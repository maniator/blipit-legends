import { generateRoster } from "@shared/utils/roster";

import type { TeamWithRoster } from "@storage/types";

import type { State } from "./gameStateTypes";
import {
  buildHandednessMatchup,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "./handednessMatchup";
import { resolveBatterPlayerId } from "./resolveBatterPlayerId";

type RosterState = Pick<
  State,
  | "teams"
  | "lineupOrder"
  | "lineupPositions"
  | "playerOverrides"
  | "rosterPitchers"
  | "activePitcherIdx"
  | "batterIndex"
  | "handednessByTeam"
  | "atBat"
>;

/** Authoritative configured IDs; generated IDs are for legacy/unconfigured games. */
export function resolveGameLineup(
  state: Pick<State, "teams" | "lineupOrder">,
  team: 0 | 1,
  legacyDisplayIds?: string[],
): string[] {
  const configured = state.lineupOrder[team];
  if (configured.length > 0) return configured;
  // The stats panel historically reads roster IDs for old saves with no lineup.
  // Simulation and Broadcast never supply this display-only fallback.
  if (legacyDisplayIds) return legacyDisplayIds;
  return generateRoster(state.teams[team]).batters.map((player) => player.id);
}

export function configuredPitcherId(state: RosterState, team: 0 | 1): string | undefined {
  return state.rosterPitchers?.[team]?.[state.activePitcherIdx?.[team] ?? 0];
}

export function resolveGamePitcherId(state: RosterState, team: 0 | 1): string {
  return configuredPitcherId(state, team) ?? generateRoster(state.teams[team]).pitcher.id;
}

function rosterPlayer(teamDoc: TeamWithRoster | null | undefined, id: string) {
  if (!teamDoc) return undefined;
  return [
    ...teamDoc.roster.lineup,
    ...(teamDoc.roster.bench ?? []),
    ...(teamDoc.roster.pitchers ?? []),
  ].find((player) => player.id === id);
}

/** Resolve display metadata from the game override first, then the persisted roster,
 * then the deterministic legacy roster. Metadata must never select a different active ID. */
export function resolveGamePlayer(
  state: RosterState,
  team: 0 | 1,
  id: string,
  teamDoc?: TeamWithRoster | null,
) {
  const override = state.playerOverrides[team]?.[id];
  const custom = rosterPlayer(teamDoc, id);
  const name = override?.nickname?.trim() || custom?.name;
  const position = override?.position || custom?.position;
  const roster = name && position ? undefined : generateRoster(state.teams[team]);
  const generated =
    roster && [...roster.batters, roster.pitcher].find((player) => player.id === id);
  return {
    id,
    name: name || generated?.name,
    position: position || generated?.position,
    jerseyNumber: custom?.jerseyNumber,
  };
}

/** The defensive assignment survives substitutions, unlike a player's natural position. */
export function resolveGameSlotPosition(
  state: RosterState,
  team: 0 | 1,
  slot: number,
  teamDoc?: TeamWithRoster | null,
  displayId?: string,
): string | undefined {
  const assigned = state.lineupPositions[team]?.[slot];
  if (assigned) return assigned;
  const id = displayId ?? resolveGameLineup(state, team)[slot];
  return id ? resolveGamePlayer(state, team, id, teamDoc).position : undefined;
}

/** Match the pitch pipeline's handedness rules, including its legacy R/R defaults.
 * Roster metadata is not an independent authority on simulation handedness. */
export function resolveConfiguredGameMatchup(state: State) {
  const battingTeam = state.atBat;
  const pitchingTeam = (1 - battingTeam) as 0 | 1;
  const batterSlot = state.batterIndex[battingTeam];
  const configuredBatter = state.lineupOrder[battingTeam]?.[batterSlot];
  const configuredPitcher = configuredPitcherId(state, pitchingTeam);
  // For an explicitly configured lineup, use only the in-game handedness map.
  // Roster edits and presentation metadata cannot change the actual matchup.
  const pitcherHandedness = configuredPitcher
    ? resolvePitcherHandedness(
        state.handednessByTeam[pitchingTeam]?.[configuredPitcher],
        configuredPitcher,
      )
    : "R";
  const batterHandedness = configuredBatter
    ? resolvePlayerHandedness(
        state.handednessByTeam[battingTeam]?.[configuredBatter],
        configuredBatter,
      )
    : "R";
  return {
    configuredBatterId: configuredBatter,
    configuredPitcherId: configuredPitcher,
    ...buildHandednessMatchup(batterHandedness, pitcherHandedness),
  };
}

/** Consumers that need identities also resolve the canonical legacy fallback. The
 * pitch pipeline needs only configured IDs and does not generate a roster. */
export function resolveGameMatchup(state: State) {
  const battingTeam = state.atBat;
  const pitchingTeam = (1 - battingTeam) as 0 | 1;
  return {
    ...resolveConfiguredGameMatchup(state),
    batterId: resolveBatterPlayerId(state, battingTeam, state.batterIndex[battingTeam]),
    pitcherId: resolveGamePitcherId(state, pitchingTeam),
  };
}

export function resolveGameThrowingSide(state: RosterState, team: 0 | 1, id: string): "R" | "L" {
  return resolvePitcherHandedness(state.handednessByTeam[team]?.[id], id);
}
