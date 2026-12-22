import { BATTING_POSITIONS } from "@shared/utils/roster";

import type { State } from "../gameStateTypes";
import {
  resolveEffectiveBatterSide,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "../handednessMatchup";
import type { BattedBallType } from "../pitchSimulation";
import type { ResolvedPlayerMods, Strategy } from "../playerTypes";
import { resolveBatterPlayerId } from "../resolveBatterPlayerId";
import { ZERO_MODS } from "../resolvePlayerMods";
import type { DefenderInput } from "./defense";
import { setDefense, sprintSpeed } from "./defense";
import type { HitPitch } from "./launch";
import type { BallInPlayInput } from "./resolveBallInPlay";
import type { Runner, StartBase } from "./runners";
import { NEUTRAL_WEATHER } from "./weather";

const LINEUP_SIZE = 9;

export interface PlayInputOptions {
  contact: BattedBallType;
  strategy: Strategy;
  pitch?: HitPitch;
  playSeed: number;
}

/** Reads what the ball-in-play model needs from the game, including saves with gaps in them. */
export const buildPlayInput = (
  state: State,
  { contact, strategy, pitch, playSeed }: PlayInputOptions,
): BallInPlayInput => {
  const batting = state.atBat;
  const fielding = (1 - batting) as 0 | 1;
  const modsOf = (team: 0 | 1, id: string | null | undefined): ResolvedPlayerMods =>
    (id ? state.resolvedMods?.[team]?.[id] : undefined) ?? ZERO_MODS;

  const batterId = resolveBatterPlayerId(state, batting, state.batterIndex[batting]);
  const pitcherId = state.rosterPitchers?.[fielding]?.[state.activePitcherIdx?.[fielding] ?? 0];
  const pitcherHand = pitcherId
    ? resolvePitcherHandedness(state.handednessByTeam?.[fielding]?.[pitcherId], pitcherId)
    : "R";
  const batterSide = resolveEffectiveBatterSide(
    resolvePlayerHandedness(state.handednessByTeam?.[batting]?.[batterId], batterId),
    pitcherHand,
  );

  const runnerFrom = (id: string | null, from: StartBase): Runner => ({
    id,
    from,
    sprint: sprintSpeed(modsOf(batting, id).speedMod),
  });
  const runners = ([0, 1, 2] as const)
    .filter((base) => state.baseLayout[base])
    .map((base) => runnerFrom(state.baseRunnerIds?.[base] ?? null, (base + 1) as StartBase));

  const defenderFor = (playerId: string, position: string): DefenderInput => ({
    playerId,
    position,
    naturalPosition: state.playerOverrides?.[fielding]?.[playerId]?.position,
    speedMod: modsOf(fielding, playerId).speedMod,
    fielding: state.playerOverrides?.[fielding]?.[playerId]?.fielding,
  });
  const hasLineup = (state.lineupOrder?.[fielding]?.length ?? 0) > 0;
  const lineup = Array.from({ length: LINEUP_SIZE }, (_, slot) => {
    const playerId = resolveBatterPlayerId(state, fielding, slot);
    const position =
      state.lineupPositions?.[fielding]?.[slot] ||
      state.playerOverrides?.[fielding]?.[playerId]?.position ||
      (hasLineup ? "" : BATTING_POSITIONS[slot]);
    return defenderFor(playerId, position);
  });

  return {
    contact,
    batter: runnerFrom(batterId, 0),
    batterSide,
    batterPowerMod: modsOf(batting, batterId).powerMod,
    pitcherVelocityMod: modsOf(fielding, pitcherId).velocityMod,
    strategy,
    pitch,
    outs: state.outs,
    runners,
    defense: setDefense({
      lineup,
      pitcher: pitcherId ? defenderFor(pitcherId, "P") : null,
      batterSide,
      shift: state.defensiveShift ?? false,
      outs: state.outs,
      runnerOnFirst: Boolean(state.baseLayout[0]),
      runnerOnSecond: Boolean(state.baseLayout[1]),
    }),
    weather: state.weather ?? NEUTRAL_WEATHER,
    playSeed,
  };
};
