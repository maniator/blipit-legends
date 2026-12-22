import type { Strategy } from "@feat/gameplay/context/index";

/**
 * What each strategy does, and what it costs, next to Balanced. The words say only what whole games
 * measure in today's engine and in `packages/engine` alike (see "What a strategy is worth" in its
 * docs/decisions.md): change them together.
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
    effect: "Swings and runs more. More home runs, but far fewer walks.",
  },
  {
    value: "patient",
    name: "Patient",
    effect: "Waits for a good pitch. Far more walks, but hardly any steals.",
  },
  {
    value: "contact",
    name: "Contact",
    effect: "Misses less. Fewer strikeouts and more hits, but a little less power.",
  },
  {
    value: "power",
    name: "Power",
    effect: "Swings hard, runs less. The most home runs, but many more strikeouts.",
  },
];
