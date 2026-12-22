import type { GameSummary } from "@feat/gameplay/sim/headless";
import { BATTING_POSITIONS } from "@shared/utils/roster";

import type { TeamPlayer } from "@storage/types";

import { makePlayer } from "./customTeams";

/** A complete, repeatable roster as a season locks it in: nine batters, two starters, two relievers. */
export const makeRosterSnapshot = (key: string) => {
  const pitcher = (id: string, pitchingRole: "SP" | "RP"): TeamPlayer =>
    makePlayer({ id: `${key}_${id}`, name: `${key} ${id}`, role: "pitcher", pitchingRole });
  return {
    id: `ct_${key}`,
    name: key,
    lineup: Array.from({ length: 9 }, (_, i) =>
      makePlayer({
        id: `${key}_b${i + 1}`,
        name: `${key} b${i + 1}`,
        position: BATTING_POSITIONS[i],
      }),
    ),
    bench: [makePlayer({ id: `${key}_bench`, name: `${key} bench` })],
    pitchers: [
      pitcher("sp1", "SP"),
      pitcher("sp2", "SP"),
      pitcher("rp1", "RP"),
      pitcher("rp2", "RP"),
    ],
  };
};

/** The result of a played game, with only the interesting parts spelled out. */
export const makeGameSummary = (overrides: Partial<GameSummary> = {}): GameSummary => ({
  homeScore: 0,
  awayScore: 0,
  innings: 9,
  lineScore: [Array(9).fill(0), Array(9).fill(0)],
  hits: [0, 0],
  pitchers: [[], []],
  ...overrides,
});
