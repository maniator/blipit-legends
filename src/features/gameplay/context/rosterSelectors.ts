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
): string[] {
  const configured = state.lineupOrder[team];
  if (configured.length > 0) return configured;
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
  const roster = generateRoster(state.teams[team]);
  const generated = [...roster.batters, roster.pitcher].find((player) => player.id === id);
  return {
    id,
    name: override?.nickname?.trim() || custom?.name || generated?.name,
    position: override?.position || custom?.position || generated?.position,
    jerseyNumber: custom?.jerseyNumber,
  };
}

/** The defensive assignment survives substitutions, unlike a player's natural position. */
export function resolveGameSlotPosition(
  state: RosterState,
  team: 0 | 1,
  slot: number,
  teamDoc?: TeamWithRoster | null,
): string | undefined {
  const assigned = state.lineupPositions[team]?.[slot];
  if (assigned) return assigned;
  const id = resolveGameLineup(state, team)[slot];
  return id ? resolveGamePlayer(state, team, id, teamDoc).position : undefined;
}

/** Match the pitch pipeline's handedness rules, including its legacy R/R defaults.
 * Roster metadata is not an independent authority on simulation handedness. */
export function resolveGameMatchup(state: State) {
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
    batterId: resolveBatterPlayerId(state, battingTeam, batterSlot),
    pitcherId: resolveGamePitcherId(state, pitchingTeam),
    configuredBatterId: configuredBatter,
    configuredPitcherId: configuredPitcher,
    ...buildHandednessMatchup(batterHandedness, pitcherHandedness),
  };
}

export function resolveGameThrowingSide(state: RosterState, team: 0 | 1, id: string): "R" | "L" {
  return resolvePitcherHandedness(state.handednessByTeam[team]?.[id], id);
}
