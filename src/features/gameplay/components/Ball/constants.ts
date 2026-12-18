import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";

export const PITCH_MS = 900;
export const HIT_MS = 1400;
export const CONTACT_PERCENT = 70;
export const HIT_TYPES: Partial<Record<SimulationOutcome["kind"], Hit>> = {
  single: Hit.Single,
  double: Hit.Double,
  triple: Hit.Triple,
  "home-run": Hit.Homerun,
};

/** Classic hits start at home plate. Other deliveries reach it on the
 * second keyframe. A decision or steal has no pitched ball. */
export function classicContactMs(outcome: SimulationOutcome): number | null {
  if (
    ["shift", "substitution", "steal", "caught-stealing"].includes(outcome.kind) ||
    (outcome.kind === "walk" && outcome.intentional)
  )
    return null;
  return HIT_TYPES[outcome.kind] !== undefined ? 0 : (PITCH_MS * CONTACT_PERCENT) / 100;
}

export const hitDistances: Record<Hit, number> = {
  [Hit.Single]: 120,
  [Hit.Double]: 200,
  [Hit.Triple]: 280,
  [Hit.Homerun]: 400,
  [Hit.Walk]: 0,
};
