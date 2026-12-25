import type { ParkDesign } from "./design";
import { NET, stops, wallAt, wallHeightAt } from "./layout";
import type { MeshBuilder, Point } from "./meshBuilder";
import { AISLE, aisleAt, type Row, type Section, SECTIONS } from "./stands";

/**
 * Railings wherever somebody in the stands could fall. They follow American building rules: a low
 * rail before seated people so they can see over it, and a full guard at the foot of the aisles and
 * along stepped sides.
 */

/** Tops of the rails above the floor: before seats, before aisles and along sides, beside steps. */
export const RAIL = { seats: 0.68, guard: 1.07, steps: 0.86 } as const;
/** A lower edge than this needs no rail. */
const SAFE_DROP = 0.5;

/** Thicknesses: slim before the seats, where people look over them, and sturdier elsewhere. */
interface Gauge {
  top: number;
  bar: number;
}
const SLIM: Gauge = { top: 0.04, bar: 0.022 };
const STURDY: Gauge = { top: 0.05, bar: 0.032 };
/** Front rails stand just before the first row, side rails on the face of the wall. */
const BEFORE = 0.06;
const BESIDE = 0.03;

type Bars = readonly number[];
const evenly = (top: number, bars: number): Bars =>
  Array.from({ length: bars }, (_, i) => (top * (i + 1)) / bars);

const up = ([x, y, z]: Point, by: number): Point => [x, y + by, z];
const at = (u: number, out: number, y: number, aside = 0): Point => {
  const { x, z, nx, nz } = wallAt(u);
  return [x + nx * out - nz * aside, y, z + nz * out + nx * aside];
};

interface Rail extends Gauge {
  heights: Bars;
  color: string;
}

const rail = (
  metal: MeshBuilder,
  feet: readonly Point[],
  { heights, color, top: thick, bar }: Rail,
): void => {
  const top = heights[heights.length - 1]!;
  feet.forEach((p, i) => {
    metal.beam(p, up(p, top), thick, color);
    const next = feet[i + 1];
    if (!next) return;
    for (const h of heights) metal.beam(up(p, h), up(next, h), h === top ? thick : bar, color);
  });
};

/** Height of the seating floor at a spot, or of the ground where no deck reaches. */
const floorAt = (u: number, out: number): number =>
  SECTIONS.reduce((highest, { from, to, rows, tier }) => {
    if (u < from || u > to) return highest;
    const row = rows.find((r) => out >= r.out && out < r.out + tier.tread);
    return row ? Math.max(highest, row.y) : highest;
  }, 0);

/** Whether a fall from the end of a row, at a section's first or last side, needs a rail. */
const openBeside = (section: Section, row: Row, end: "from" | "to"): boolean => {
  const across = section[end] + (end === "from" ? -0.2 : 0.2);
  const middle = row.out + section.tier.tread / 2;
  return row.y - floorAt(across, middle) > SAFE_DROP;
};

/** Whether the wall before a deck, or the net on top of it, already keeps people in. */
const closedBefore = (u: number, first: Row, tier: Section["tier"]): boolean =>
  tier.name === "lower" &&
  (first.index > 0 || (u > NET.from && u < NET.to) || wallHeightAt(u) - first.y >= RAIL.guard);

/** Neighbours that all pass a test, gathered into unbroken runs. */
const runs = <T>(items: readonly T[], open: (item: T, i: number) => boolean): T[][] => {
  const found: T[][] = [];
  items.forEach((item, i) => {
    if (!open(item, i)) return;
    if (i > 0 && found.length && found.at(-1)!.at(-1) === items[i - 1]) found.at(-1)!.push(item);
    else found.push([item]);
  });
  return found;
};

const frontRail = (section: Section, metal: MeshBuilder, color: string): void => {
  const { from, to, rows, tier } = section;
  const first = rows[0]!;
  const out = first.out - BEFORE;
  // Bars lower than the padded wall before the lower deck would never be seen.
  const wall = tier.name === "lower" && first.index === 0 ? wallHeightAt((from + to) / 2) : 0;
  const heights = evenly(RAIL.seats, 3).filter((h) => first.y + h > wall + 0.1);
  const us = stops(from, to, 3);
  const spans = us.slice(1).map((end, i) => [us[i]!, end] as const);
  // Rails overlap a wall or net by a step, so no gap is left where it ends.
  const open = ([a, b]: readonly [number, number]): boolean =>
    ![a - 1, b + 1].every((u) => closedBefore(u, first, tier));
  for (const run of runs(spans, open)) {
    const feet = [run[0]![0], ...run.map(([, end]) => end)].map((u) => at(u, out, first.y));
    rail(metal, feet, { ...SLIM, heights, color });
  }
  const guard = (u: number, l: number, r: number): void =>
    rail(metal, [at(u, out, first.y, l), at(u, out, first.y, r)], {
      ...STURDY,
      heights: [RAIL.guard - 0.18, RAIL.guard],
      color,
    });
  const half = AISLE / 2;
  if (first.index > 0) {
    // The aisles at either end of a dugout come down to a gap beside its roof.
    if (SECTIONS[section.id - 1]!.rows[0]!.index === 0) guard(from, 0, half);
    if (SECTIONS[section.id + 1]!.rows[0]!.index === 0) guard(to, -half, 0);
  } else if (!closedBefore(from, first, tier)) guard(from, from === tier.from ? 0 : -half, half);
};

/** Down the stepped side of a section, wherever what lies beside it is lower. */
const sideRail = (
  section: Section,
  end: "from" | "to",
  metal: MeshBuilder,
  color: string,
): void => {
  const { rows, tier } = section;
  const aside = end === "from" ? -BESIDE : BESIDE;
  const heights = evenly(RAIL.guard, 3);
  for (const run of runs(rows, (row) => openBeside(section, row, end))) {
    const last = run.at(-1)!;
    // Up to the next step, or along the last row to the wall behind it.
    const next = rows.find((row) => row.index === last.index + 1);
    const feet = [...run, next ?? { out: last.out + tier.tread, y: last.y }];
    rail(
      metal,
      feet.map(({ out, y }) => at(section[end], out, y, aside)),
      { ...STURDY, heights, color },
    );
  }
};

/** A loop to hold beside every second aisle seat. The way into each row stays free. */
const stepRails = (section: Section, metal: MeshBuilder, color: string): void => {
  const { from, rows, tier } = section;
  if (from === tier.from) return;
  rows.slice(0, -1).forEach((row, i) => {
    if (i % 2) return;
    const rise = rows[i + 1]!.y - row.y;
    const { halfWidth } = aisleAt(section, row.out);
    const [low, high] = [0.5, 0.97].map((share) =>
      at(from, row.out + tier.tread * share, row.y, halfWidth - 0.03),
    ) as [Point, Point];
    const [a, b] = [up(low, RAIL.steps), up(high, RAIL.steps + rise * 0.47)];
    metal
      .beam(low, a, STURDY.top, color)
      .beam(high, b, STURDY.top, color)
      .beam(a, b, STURDY.top, color);
  });
};

export const buildRailings = (metal: MeshBuilder, design: ParkDesign): void => {
  for (const section of SECTIONS) {
    frontRail(section, metal, design.steel);
    stepRails(section, metal, design.steel);
    sideRail(section, "from", metal, design.steel);
    sideRail(section, "to", metal, design.steel);
  }
};
