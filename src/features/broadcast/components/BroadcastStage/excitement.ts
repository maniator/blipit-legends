import type { State } from "@feat/gameplay/context/index";

/** Baseline crowd energy, 0–1, from what the viewer already knows about the game. */
export const excitementOf = (state: State): number => {
  if (state.gameOver) return 0.5;
  const margin = Math.abs(state.score[0] - state.score[1]);
  const late = Math.min(1, Math.max(0, state.inning - 5) / 4);
  const close = margin === 0 ? 1 : margin === 1 ? 0.85 : margin <= 3 ? 0.5 : 0.1;
  const runners = state.baseLayout.filter(Boolean).length;
  const pressure = runners * 0.1 + (state.strikes === 2 ? 0.08 : 0) + (state.outs === 2 ? 0.05 : 0);
  return Math.min(1, 0.18 + late * close * 0.45 + pressure);
};
