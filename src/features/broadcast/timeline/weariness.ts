import type { State } from "@feat/gameplay/context/index";
import { computeFatigueFactor } from "@feat/gameplay/context/pitchSimulation";

/** The game's fatigue at which a pitcher starts to show it, and at which he looks finished. */
const SHOWS = 1.04;
const FINISHED = 1.35;

/**
 * How worn out the man on the mound looks, from 0 to 1. It is the number the simulator itself
 * uses to make him easier to hit, so what a manager sees is what is really happening.
 */
export const weariness = (state: State): number => {
  const team = state.atBat === 0 ? 1 : 0;
  const id = state.rosterPitchers?.[team]?.[state.activePitcherIdx?.[team] ?? 0];
  const stamina = (id && state.resolvedMods?.[team]?.[id]?.staminaMod) || 0;
  const pitches = state.pitcherPitchCount?.[team] ?? 0;
  const faced = state.pitcherBattersFaced?.[team] ?? 0;
  const factor = computeFatigueFactor(pitches, faced, stamina);
  return Math.min(1, Math.max(0, (factor - SHOWS) / (FINISHED - SHOWS)));
};
