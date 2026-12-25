import { Color, SRGBColorSpace } from "three";

import type { TeamLook } from "../types";
import { choose, pick, seedOf } from "./variety";

/**
 * What makes one ballpark look different from another. A new park is a new design, not new
 * rendering code. The field itself, its fences and the stands are the same in all of them, because
 * the engine plays every game in the same dimensions.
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
  mowing: Mowing;
  /** What the infield dirt is mixed from: a factor for red, green and blue. */
  clay: readonly [number, number, number];
  /** What stands beyond right-center, which the park is named for. */
  landmark: Landmark;
  /** How much of a city and of a wood there is around it, where 1 is some of each. */
  city: number;
  trees: number;
}

/** In the order the shader counts them. */
export const MOWINGS = ["stripes", "checker", "diamond", "rings", "fan"] as const;
export type Mowing = (typeof MOWINGS)[number];

export type Landmark =
  | "lighthouse"
  | "smokestacks"
  | "windmill"
  | "lantern"
  | "watermill"
  | "watertower"
  | "barn"
  | "mountains"
  | "bridge"
  | "cannery";

interface Place extends Pick<ParkDesign, "steel" | "brick" | "roof" | "landmark"> {
  name: string;
  surroundings: readonly [city: number, trees: number];
}

/** Each kind of place has its own buildings. The order is part of every park, so add at the end. */
const PLACES: readonly Place[] = [
  { name: "Harbor", landmark: "lighthouse", steel: "#26303c", brick: "#a89a80", roof: "#37424d", surroundings: [0.9, 0.5] },
  { name: "Foundry", landmark: "smokestacks", steel: "#2a2a2b", brick: "#8a4a38", roof: "#4a4644", surroundings: [1.5, 0.3] },
  { name: "Prairie", landmark: "windmill", steel: "#5b5a52", brick: "#a98d66", roof: "#7a3c30", surroundings: [0, 0.35] },
  { name: "Lantern", landmark: "lantern", steel: "#3a2f24", brick: "#7b4234", roof: "#5a4a2e", surroundings: [1.2, 0.7] },
  { name: "Mill Creek", landmark: "watermill", steel: "#1d3b30", brick: "#8b8878", roof: "#2c4a40", surroundings: [0.15, 1.3] },
  { name: "Copperline", landmark: "watertower", steel: "#3b4a45", brick: "#94624c", roof: "#4f8372", surroundings: [1.2, 0.6] },
  { name: "Orchard", landmark: "barn", steel: "#1f4a37", brick: "#8a5140", roof: "#7d2f29", surroundings: [0.1, 1.6] },
  { name: "Summit", landmark: "mountains", steel: "#33383d", brick: "#7f8488", roof: "#40545a", surroundings: [0.3, 1.2] },
  { name: "Riverbend", landmark: "bridge", steel: "#223a40", brick: "#9a6a50", roof: "#40545a", surroundings: [1.1, 0.8] },
  { name: "Cannery", landmark: "cannery", steel: "#4a3530", brick: "#99452f", roof: "#6a6f70", surroundings: [1, 0.4] },
]; // prettier-ignore
const KINDS = ["Park", "Field", "Yard", "Grounds", "Stadium"];

/** Padding on the fence. All of it is dark, or nobody would see a white ball in front of it. */
const WALLS = ["#24573f", "#1c4a33", "#1f3d5c", "#26515a", "#3a3f44", "#5a2a2c"] as const;

const CLAYS = [
  [1, 1, 1],
  [1.16, 0.9, 0.78],
  [0.84, 0.88, 0.94],
  [1.08, 1.06, 1],
] as const;

/** Seats in the club's color, as dark as painted plastic is, or in its other one if it has none. */
const seatColor = ({ primary, secondary }: TeamLook): string => {
  const [club] = [primary, secondary]
    .map((hex) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace))
    .filter(({ s, l }) => s > 0.25 && l > 0.08 && l < 0.85);
  if (!club) return "#34393d";
  const light = Math.min(0.32, Math.max(0.2, club.l));
  return `#${new Color().setHSL(club.h, Math.min(0.75, club.s), light, SRGBColorSpace).getHexString()}`;
};

/** The same team has the same park on every device: all of it follows from its id and its colors. */
export const designFor = (identity: string, home: TeamLook): ParkDesign => {
  const seed = seedOf(`ballpark:${identity || home.abbreviation}`);
  const { name, surroundings, ...place } = choose(PLACES, pick(seed, 1));
  const [city, trees] = surroundings;
  return {
    ...place,
    ...{ city, trees },
    seed,
    name: `${name} ${choose(KINDS, pick(seed, 2))}`,
    seat: seatColor(home),
    wall: choose(WALLS, pick(seed, 4)),
    concrete: "#908c85",
    mowing: choose(MOWINGS, pick(seed, 3)),
    clay: choose(CLAYS, pick(seed, 5)),
  };
};
