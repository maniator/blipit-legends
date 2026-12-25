import type { LineupSpot, Player, Setup, TeamSheet, Weather } from "@blipit/engine";
import type { Weather as GameWeather } from "@feat/gameplay/context/ballInPlay";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "@feat/gameplay/context/handednessMatchup";
import type { PlayerCustomization, PlayerStats } from "@feat/gameplay/context/playerTypes";
import { ZERO_MODS } from "@feat/gameplay/context/resolvePlayerMods";
import { AVERAGE_FIELDING, estimatedFielding } from "@shared/utils/fielding";
import { throwingHand } from "@shared/utils/throwingHand";

export type Side = 0 | 1;
export const SIDES = [0, 1] as const;

export const nameOf = (state: State, side: Side, id: string): string =>
  state.playerOverrides[side][id]?.nickname ?? id.slice(0, 8);

/** Only a pitcher marked as a starter may not come in from the bullpen. */
const canRelieve = (player: PlayerCustomization | undefined): boolean =>
  player?.pitchingRole !== "SP";

/** The number that today's game measures its presets from. */
const PRESET_ZERO = 60;

/**
 * What the teams that the app makes and ships average. The engine is tuned on average teams, so
 * these are the numbers that bring real scores.
 */
const AVERAGE: Record<keyof PlayerStats, number> = {
  ...{ contact: 50, power: 50, speed: 45, stamina: 60 },
  ...{ velocity: 53, control: 53, movement: 53 },
};

/** From points above average on the editor's 0-100 to the scale that the engine is tuned on. */
const toEngine = (above: number): number => above / 3;

/**
 * A deliberately small tradeoff, in engine rating points. Missing measurements are neutral.
 */
const physicalAdjustments = (physical: PlayerCustomization["physical"]) => {
  const bounded = (value: number) => Math.max(-1, Math.min(1, value));
  const height =
    typeof physical?.heightCm === "number" && Number.isFinite(physical.heightCm)
      ? bounded((physical.heightCm - 185) / 15)
      : 0;
  const weight =
    typeof physical?.weightKg === "number" && Number.isFinite(physical.weightKg)
      ? bounded((physical.weightKg - 90) / 25)
      : 0;
  return { power: 0.5 * height + weight, speed: -0.5 * height - weight };
};

const playerFrom = (state: State, side: Side, id: string, pitches: boolean): Player => {
  const hand = state.handednessByTeam[side][id];
  const player = state.playerOverrides[side][id];
  const mods = state.resolvedMods[side][id] ?? ZERO_MODS;
  const physical = physicalAdjustments(player?.physical);
  // Teams without the numbers themselves only have the presets, which are rounded.
  const rating = (name: keyof PlayerStats): number => {
    const stat = player?.stats?.[name] ?? PRESET_ZERO + mods[`${name}Mod`];
    return toEngine(stat - AVERAGE[name]);
  };
  return {
    id,
    name: nameOf(state, side, id),
    bats: resolvePlayerHandedness(hand, id),
    throws: pitches
      ? resolvePitcherHandedness(hand, id)
      : throwingHand(resolvePlayerHandedness(hand, id), player?.throwingHand),
    ratings: {
      contact: rating("contact"),
      power: rating("power") + physical.power,
      speed: rating("speed") + physical.speed,
      stamina: rating("stamina"),
      velocity: rating("velocity"),
      control: rating("control"),
      movement: rating("movement"),
      fielding: toEngine((player?.fielding ?? estimatedFielding(id)) - AVERAGE_FIELDING),
    },
    ...(pitches && player?.condition !== undefined && { condition: player.condition }),
    ...(pitches && player?.startsSoon && { startsSoon: true }),
  };
};

const sheetFrom = (state: State, side: Side): TeamSheet => {
  const lineup = state.lineupOrder[side];
  const bench = state.rosterBench[side];
  const pitchers = state.rosterPitchers[side];
  const startingPitcher = pitchers[state.activePitcherIdx[side]];
  const hitters = [...lineup, ...bench].map((id) => playerFrom(state, side, id, false));
  const arms = pitchers.map((id) => playerFrom(state, side, id, true));
  return {
    id: state.teams[side],
    name: state.teamLabels[side],
    players: Object.fromEntries([...hitters, ...arms].map((player) => [player.id, player])),
    lineup: lineup.map((id, i) => ({ id, spot: state.lineupPositions[side][i] as LineupSpot })),
    startingPitcher,
    bench,
    bullpen: [...new Set(pitchers)].filter(
      (id) =>
        id !== startingPitcher &&
        !lineup.includes(id) &&
        !bench.includes(id) &&
        canRelieve(state.playerOverrides[side][id]),
    ),
  };
};

const METRES_A_SECOND = 0.44704;

/**
 * Browsers may work out the last digit of a sine differently, and then a game with the same seed
 * could end differently on another device. The engine has no such sums of its own.
 */
const sameEverywhere = (value: number): number => Math.round(value * 1e9) / 1e9;

/** The same wind and temperature that the play-by-play announces, in the engine's units. */
const weatherFrom = ({ temperatureF, windMph, windTowardDeg }: GameWeather): Weather => {
  const speed = windMph * METRES_A_SECOND;
  const toward = (windTowardDeg * Math.PI) / 180;
  return {
    wind: [Math.sin(toward) * speed, -Math.cos(toward) * speed].map(sameEverywhere) as [
      number,
      number,
    ],
    celsius: ((temperatureF - 32) * 5) / 9,
  };
};

/** What the engine needs to know before the first pitch, from the state that `setTeams` made. */
export const setupFrom = (state: State, seed: number): Setup => ({
  gameId: state.gameInstanceId ?? "",
  seed,
  teams: [sheetFrom(state, 0), sheetFrom(state, 1)],
  rules: { innings: 9, extraInningRunner: true },
  umpires: state.umpires,
  ...(state.weather && { weather: weatherFrom(state.weather) }),
  // For the 3D picture. Saves leave them out.
  tracks: true,
});
