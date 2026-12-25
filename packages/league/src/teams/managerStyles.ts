import { fnv1a } from "../base";

/**
 * How a team's own manager decides while no person does. Each trait runs from -1 to 1, and 0 is an
 * average manager of the major leagues. The engine has the same shape and says what a trait does.
 */
export interface ManagerStyle {
  /** Changes pitchers late (-1) or early (1). */
  hook: number;
  /** Seldom steals (-1) or often (1). */
  steals: number;
  /** Keeps the regulars in (-1) or uses the bench (1). */
  bench: number;
}

export type ManagerStyleName =
  | "byTheBook"
  | "quickHook"
  | "longLeash"
  | "greenLight"
  | "stationToStation"
  | "matchups"
  | "oldSchool"
  | "daring";

/** The styles that teams are given. A new one goes at the end of `DRAWN` with a new way to draw. */
export const MANAGER_STYLES: Readonly<Record<ManagerStyleName, ManagerStyle>> = {
  byTheBook: { hook: 0, steals: 0, bench: 0 },
  quickHook: { hook: 1, steals: 0, bench: 0 },
  longLeash: { hook: -1, steals: 0, bench: 0 },
  greenLight: { hook: 0, steals: 1, bench: 0 },
  stationToStation: { hook: 0, steals: -1, bench: 0 },
  matchups: { hook: 0.5, steals: 0, bench: 1 },
  oldSchool: { hook: -0.5, steals: -0.5, bench: -1 },
  daring: { hook: 0.5, steals: 1, bench: 0.5 },
};

/** In the order they are drawn in. Changing it gives teams another manager in the middle of a season. */
const DRAWN: readonly ManagerStyleName[] = [
  "byTheBook",
  "quickHook",
  "longLeash",
  "greenLight",
  "stationToStation",
  "matchups",
  "oldSchool",
  "daring",
];

/** The style of a team that has none of its own. The same id gives the same one on every device. */
export const managerStyleOf = (teamId: string): ManagerStyle => {
  const drawn = parseInt(fnv1a(`${teamId}:manager`), 16) / 2 ** 32;
  return { ...MANAGER_STYLES[DRAWN[Math.floor(drawn * DRAWN.length)]] };
};
