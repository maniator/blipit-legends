import type { CapColors } from "./capColors";

/** Art gets a dark outline by itself; `fill` and `line` are details drawn without one. */
export type Art = Shape | readonly Art[];
export type Drawing = (colors: CapColors) => Art;

export interface Spot {
  x: number;
  y: number;
  scale?: number;
  /** Degrees, clockwise. */
  turn?: number;
  mirrored?: boolean;
}

/** A circle to take out of a shape: center x, center y, radius. */
export type Bite = readonly [x: number, y: number, radius: number];

/** Where a letter sits: its font units times the scale, then moved. */
export interface Stretch {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
}

export interface AreaShape {
  kind: "area";
  path: string;
  color: string;
  outlined: boolean;
  /** Color of a second edge between the fill and the outline. */
  edge?: string;
}

export interface LineShape {
  kind: "line";
  path: string;
  color: string;
  width: number;
  outlined: boolean;
}

export type Shape =
  | AreaShape
  | LineShape
  | { kind: "placed"; spot: Spot; art: Art }
  | { kind: "stretched"; stretch: Stretch; art: Art }
  /** Shows only what lies inside `path`. Counts for the size of the picture when `sizes` is set. */
  | { kind: "inside"; path: string; art: Art; sizes: boolean }
  | { kind: "bitten"; bites: readonly Bite[]; path: string; stretch?: Stretch; art: Art }
  /** Draws nothing, but the picture is sized to include this point. */
  | { kind: "reach"; x: number; y: number };

export const isList = (art: Art): art is readonly Art[] => Array.isArray(art);

export const outlined = (path: string, color: string, edge?: string): Art => ({
  kind: "area",
  path,
  color,
  outlined: true,
  edge,
});

export const fill = (path: string, color: string): Art => ({
  kind: "area",
  path,
  color,
  outlined: false,
});

export const outlinedLine = (path: string, width: number, color: string): Art => ({
  kind: "line",
  path,
  color,
  width,
  outlined: true,
});

export const line = (path: string, width: number, color: string): Art => ({
  kind: "line",
  path,
  color,
  width,
  outlined: false,
});

export const place = (spot: Spot, art: Art): Art => ({ kind: "placed", spot, art });

/** Details that stay inside a shape drawn before them. */
export const inside = (path: string, art: Art): Art => ({
  kind: "inside",
  path,
  art,
  sizes: false,
});

/** Main art with a part cut away. */
export const croppedTo = (path: string, art: Art): Art => ({
  kind: "inside",
  path,
  art,
  sizes: true,
});

export const reach = (x: number, y: number): Art => ({ kind: "reach", x, y });

/** The art and its mirror image across x = 0. */
export const bothSides = (art: Art): Art => [art, place({ x: 0, y: 0, mirrored: true }, art)];

export const circle = (x: number, y: number, radiusX: number, radiusY = radiusX): string =>
  `M${x - radiusX} ${y}a${radiusX} ${radiusY} 0 1 0 ${2 * radiusX} 0a${radiusX} ${radiusY} 0 1 0 ${-2 * radiusX} 0Z`;

/** Two numbers are a straight line to a point, six are a curve. */
type Step =
  | readonly [x: number, y: number]
  | readonly [x1: number, y1: number, x2: number, y2: number, x: number, y: number];

const endOf = (step: Step): readonly [number, number] =>
  step.length === 2 ? step : [step[4], step[5]];

/** A closed outline from its right half: starts at the top middle and is mirrored to the left. */
export const symmetric = (top: number, steps: readonly Step[]): string => {
  const down = steps.map((step) => (step.length === 2 ? "L" : "C") + step.join(" "));
  const up = steps.map((step, index) => {
    const [x, y] = index === 0 ? [0, top] : endOf(steps[index - 1]);
    if (step.length === 2) return `L${-x} ${y}`;
    const [x1, y1, x2, y2] = step;
    return `C${-x2} ${y2} ${-x1} ${y1} ${-x} ${y}`;
  });
  return `M0 ${top}${down.join("")}${up.reverse().join("")}Z`;
};

export const roundTo = (value: number, digits = 2): number => Number(value.toFixed(digits));

/** Dots in one color: center x, center y, radius. */
export const dots = (
  spots: readonly (readonly [x: number, y: number, radius: number])[],
  color: string,
): Art => spots.map(([x, y, radius]) => fill(circle(x, y, radius), color));
