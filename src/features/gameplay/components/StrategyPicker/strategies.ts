import type { Strategy } from "@feat/gameplay/context/index";

/**
 * What each strategy does, and what it costs, next to Balanced. The words follow what whole games
 * measure in `packages/engine` (see "What a strategy is worth" in its docs/decisions.md): change
 * them together.
 */
export const STRATEGIES: { value: Strategy; name: string; effect: string }[] = [
  {
    value: "balanced",
    name: "Balanced",
    effect: "A bit of everything, with no strong side and no weak one.",
  },
  {
    value: "aggressive",
    name: "Aggressive",
    effect: "Swings and runs more. More hits and home runs, but far fewer walks.",
  },
  {
    value: "patient",
    name: "Patient",
    effect: "Swings and runs less. Far more walks, but fewer hits and more strikeouts.",
  },
  {
    value: "contact",
    name: "Contact",
    effect: "Misses less. Fewer strikeouts and more hits, but fewer walks.",
  },
  {
    value: "power",
    name: "Power",
    effect: "Swings hard, runs a little less. More home runs, but more strikeouts.",
  },
];
