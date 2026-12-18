import type { State } from "./gameStateTypes";
import type { Strategy } from "./playerTypes";
import { ZERO_MODS } from "./resolvePlayerMods";
import { stratMod } from "./strategy";

/** Use the same estimate when first offering a steal and when replacing its runner. */
export const computeStealSuccessPct = (base: 0 | 1, strategy: Strategy, state: State): number => {
  const base_pct = base === 0 ? 70 : 60;
  const runnerId = state.baseRunnerIds?.[base] ?? null;
  const runnerSpeedMod = runnerId
    ? (state.resolvedMods?.[state.atBat as 0 | 1]?.[runnerId] ?? ZERO_MODS).speedMod
    : 0;
  // speedMod: +20 → 10% better steal odds; -20 → 10% worse
  const speedFactor = 1 + runnerSpeedMod / 200;
  return Math.round(base_pct * stratMod(strategy, "steal") * speedFactor);
};
