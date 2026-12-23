import type { State } from "@feat/gameplay/context/gameStateTypes";

/**
 * Whether a game of a previous version can go on on the new one. Those saved before February 25, 2026
 * can't, because they don't say who pitches.
 *
 * Part of the app's first download, so nothing here may load the engine.
 */
export const canCarryOver = (state: State): boolean =>
  ([0, 1] as const).every((side) => {
    const batters = state.lineupOrder?.[side] ?? [];
    const bench = state.rosterBench?.[side] ?? [];
    const out = state.substitutedOut?.[side] ?? [];
    const pitcher = state.rosterPitchers?.[side]?.[state.activePitcherIdx?.[side] ?? 0];
    const able = [...batters, ...bench.filter((id) => !out.includes(id) && id !== pitcher)];
    return batters.length > 0 && new Set(able).size >= 9 && pitcher !== undefined;
  });
