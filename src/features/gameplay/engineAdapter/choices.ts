import type { Game, ManagerSettings, Order } from "@blipit/engine";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import type { ManagerChoices } from "@feat/gameplay/context/newEngine";

import { SIDES } from "./teams";

/** A steal is offered above the number on the slider, as the rounded chance on screen reads. */
const above = (pct: number): number => (pct + 0.5) / 100;

export const settingsFrom = (values: ManagerDecisionValues): ManagerSettings => ({
  steal: values.stealEnabled,
  bunt: values.buntEnabled,
  intentionalWalk: values.ibbEnabled,
  pinchHitter: values.pinchHitterEnabled,
  shift: values.defensiveShiftEnabled,
  stealAt: above(values.stealMinOfferPct),
  computerStealAt: above(values.aiStealThreshold),
  quickHook: values.aiPitchingChangeAggressiveness / 100,
});

/** The orders that make the game match what is set in the controls. None when it already does. */
export const ordersFor = (game: Game, choices: ManagerChoices): Order[] => {
  const settings = settingsFrom(choices.decisionValues);
  return SIDES.flatMap((side) => {
    const orders: Order[] = [];
    const team = game.now.teams[side];
    const seat = { side, role: "manager" } as const;
    const held = game.held.includes(`${side}:manager`);
    const wanted = choices.managerMode && choices.managedTeam === side;
    if (wanted !== held) orders.push({ do: wanted ? "takeSeat" : "leaveSeat", seat });
    if (wanted && team.strategy !== choices.strategy)
      orders.push({ do: "strategy", side, value: choices.strategy });
    const differs = Object.entries(settings).some(
      ([name, value]) => team.settings[name as keyof ManagerSettings] !== value,
    );
    if (differs) orders.push({ do: "settings", side, value: settings });
    return orders;
  });
};
