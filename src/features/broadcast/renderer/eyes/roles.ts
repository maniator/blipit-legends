import type { DefensivePosition } from "@feat/broadcast/field/geometry";

/** Whose eyes can be chosen. Imports no code, because the settings are read before 3D is loaded. */

export type UmpireRole = "ump_plate" | "ump_first" | "ump_second" | "ump_third";
/** Whoever does this now: the next one takes over by itself. */
export type EyesRole = "batter" | "runner" | DefensivePosition | UmpireRole;

/** A role, or one player to stay with wherever the game takes them. */
export type EyesChoice =
  | { kind: "role"; role: EyesRole }
  | { kind: "player"; team: 0 | 1; id: string };

export const DEFAULT_EYES: EyesChoice = { kind: "role", role: "batter" };

export const ROLE_NAMES: Record<EyesRole, string> = {
  batter: "Batter",
  runner: "Lead runner",
  P: "Pitcher",
  C: "Catcher",
  "1B": "First baseman",
  "2B": "Second baseman",
  "3B": "Third baseman",
  SS: "Shortstop",
  LF: "Left fielder",
  CF: "Center fielder",
  RF: "Right fielder",
  ump_plate: "Plate umpire",
  ump_first: "First-base umpire",
  ump_second: "Second-base umpire",
  ump_third: "Third-base umpire",
};

export const isEyesRole = (value: unknown): value is EyesRole =>
  typeof value === "string" && Object.hasOwn(ROLE_NAMES, value);
