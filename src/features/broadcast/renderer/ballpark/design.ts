import type { TeamLook } from "../types";
import { choose, pick, seedOf } from "./variety";

/**
 * What makes one ballpark look different from another. A new park is a new design, not new
 * rendering code.
 */
export interface ParkDesign {
  name: string;
  seed: number;
  seat: string;
  steel: string;
  brick: string;
  wall: string;
  concrete: string;
  roof: string;
  /** Mowing pattern across the outfield. */
  mowing: "stripes" | "checker" | "diamond";
}

const PLACES = ["Harbor", "Foundry", "Prairie", "Lantern", "Mill Creek", "Copperline", "Orchard", "Summit", "Riverbend", "Cannery"]; // prettier-ignore
const KINDS = ["Park", "Field", "Yard", "Grounds", "Stadium"];

const PALETTES = [
  { seat: "#1f4a37", steel: "#1d3b30", brick: "#8a4a38", wall: "#24573f", roof: "#2c4a40" },
  { seat: "#23426f", steel: "#26303c", brick: "#8a5140", wall: "#20503b", roof: "#37424d" },
  { seat: "#6d2329", steel: "#2e2f31", brick: "#7b4234", wall: "#265443", roof: "#4a4644" },
  { seat: "#2a5a63", steel: "#223a40", brick: "#94624c", wall: "#24564c", roof: "#40545a" },
] as const;

export const designFor = (identity: string, home: TeamLook): ParkDesign => {
  const seed = seedOf(`ballpark:${identity || home.abbreviation}`);
  const palette = choose(PALETTES, pick(seed, 0));
  return {
    ...palette,
    seed,
    name: `${choose(PLACES, pick(seed, 1))} ${choose(KINDS, pick(seed, 2))}`,
    concrete: "#908c85",
    mowing: choose(["stripes", "checker", "diamond"] as const, pick(seed, 3)),
  };
};
