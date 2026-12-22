import type { State } from "@feat/gameplay/context/index";
import { generateRoster } from "@shared/utils/roster";

import { cosmeticFor } from "./cosmetic";

/** The size and build of one person. */
export interface Physique {
  /** Relative to the 1.83 m reference athlete. */
  height: number;
  /** Blend amounts for the body shapes in the model files, 0–1. */
  heavy: number;
  lean: number;
  power: number;
}

const REFERENCE = 183;
const SHORTEST = 173;
const TALLEST = 201;

/** Usual height in centimetres, how solid (+) or slight (−) people there are, and how stocky. */
const TYPICAL: Record<string, readonly [height: number, bulk: number, stocky?: number]> = {
  P: [190, -0.05],
  C: [186, 0.35, 0.25],
  "1B": [190.5, 0.35],
  "2B": [182.5, -0.2],
  SS: [185, -0.25],
  "3B": [187, 0.15],
  LF: [187.5, 0.05],
  CF: [185.5, -0.3],
  RF: [188.5, 0.1],
  DH: [188.5, 0.4],
};
const ANYONE: (typeof TYPICAL)[string] = [187.5, 0];
/** The largest rating adjustment a player can have. */
const FULL = 20;

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** The position on the team sheet, which moving someone around mid-game does not change. */
const listedAt = (state: State, team: 0 | 1, id: string): string => {
  if (state.rosterPitchers?.[team]?.includes(id)) return "P";
  const position =
    state.playerOverrides?.[team]?.[id]?.position ??
    generateRoster(state.teams[team]).batters.find((p) => p.id === id)?.position ??
    "";
  return ["SP", "RP"].includes(position) ? "P" : position;
};

/** A repeatable value from −1 to 1 that is usually near 0. */
const own = (id: string, name: string): number => {
  const vary = cosmeticFor(`${name}:${id}`);
  return vary.next() + vary.next() - 1;
};

/** Umpires and coaches: ordinary heights, and a few more years around the middle. */
const official = (id: string): Physique => ({
  height: (182 + 9 * own(id, "height")) / REFERENCE,
  heavy: 0.6 + 0.2 * own(id, "bulk"),
  lean: 0,
  power: 0,
});

/**
 * How tall and how solidly built someone is. Position and ratings only lean on what the person
 * was given at birth, so there are always exceptions, and every step is gradual: editing a
 * rating a little never turns a player into someone else. Says nothing about faces or skin.
 */
export const physiqueOf = (
  state: State,
  { team, playerId: known, role }: { team: 0 | 1 | null; playerId: string | null; role: string },
): Physique => {
  if (team === null) return official(known ?? role);
  if (role.startsWith("coach_")) return official(`${state.teams[team]}:${known ?? role}`);
  // Someone without a name on the bench still has a body of their own.
  const playerId = known ?? `${state.teams[team]}:${role}`;
  const [typical, solid, stocky = 0] = TYPICAL[listedAt(state, team, playerId)] ?? ANYONE;
  const mods = state.resolvedMods?.[team]?.[playerId];
  const { powerMod = 0, speedMod = 0, velocityMod = 0, staminaMod = 0 } = mods ?? {};
  const [power, speed, velocity, stamina] = [powerMod, speedMod, velocityMod, staminaMod].map(
    (mod) => mod / FULL,
  );
  const height = clamp(
    typical + 11 * own(playerId, "height") + 1.5 * power - 1.5 * speed + 1.9 * velocity,
    SHORTEST,
    TALLEST,
  );
  const bulk = clamp(
    solid + 0.9 * own(playerId, "bulk") + 0.25 * power - 0.3 * speed + 0.1 * velocity,
    -1,
    1,
  );
  /** How much of the bulk is belly rather than muscle. */
  const soft = clamp(
    0.12 + stocky + 0.6 * own(playerId, "soft") - 0.15 * speed - 0.15 * stamina,
    0,
    0.8,
  );
  const solidity = Math.max(0, bulk);
  return {
    height: height / REFERENCE,
    heavy: solidity * soft,
    lean: Math.max(0, -bulk) * 0.9,
    power: clamp(0.2 + 0.25 * bulk, 0, 1) * 0.6 + solidity * (1 - soft) * 0.7,
  };
};
