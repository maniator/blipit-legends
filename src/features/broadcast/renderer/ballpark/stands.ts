import type { GroundPoint } from "@feat/broadcast/field/geometry";

import {
  DUGOUT,
  dugoutCentre,
  fenceAt,
  HOME_PLATE_U,
  offsetPoint,
  stops,
  WALL_LENGTH,
  wallAt,
} from "./layout";

/** Seating plan: tiers divided into sections of stepped rows. No rendering. */

export type TierName = "lower" | "upper" | "bleacher" | "porch";

export interface Tier {
  name: TierName;
  from: number;
  to: number;
  /** Distance from the wall to the first row. */
  start: number;
  baseHeight: number;
  rows: number;
  tread: number;
  /** Rise of the first step, and how much each further step adds. */
  rise: number;
  riseGrowth: number;
}

export interface Row {
  index: number;
  out: number;
  y: number;
}

export interface Section {
  id: number;
  tier: Tier;
  from: number;
  to: number;
  rows: Row[];
  centre: readonly [number, number, number];
  radius: number;
}

export interface Seat {
  section: number;
  row: number;
  /** Position along the row, for neighbours. */
  place: number;
  x: number;
  y: number;
  z: number;
  /** Facing the field. */
  yaw: number;
}

export const SEAT_WIDTH = 0.54;
export const AISLE = 1.15;
/** Widest a section may be, measured along its middle row. */
const SECTION_WIDTH = 14.5;

const line = Math.PI / 4;
const right = (a: number, b: number): [number, number] => [fenceAt(a), fenceAt(b)];
const left = (a: number, b: number): [number, number] => [fenceAt(-b), fenceAt(-a)];
const corner = fenceAt(line) + 9;

const tier = (
  name: TierName,
  [from, to]: [number, number],
  start: number,
  baseHeight: number,
  rows: number,
  steps: [tread: number, rise: number, growth: number],
): Tier => ({
  name,
  from,
  to,
  start,
  baseHeight,
  rows,
  tread: steps[0],
  rise: steps[1],
  riseGrowth: steps[2],
});

const LOWER_STEPS: [number, number, number] = [0.84, 0.2, 0.0105];
const BLEACHER_STEPS: [number, number, number] = [0.82, 0.36, 0.004];

export const TIERS: readonly Tier[] = [
  tier("lower", [corner, WALL_LENGTH - corner], 0.7, 0.75, 25, LOWER_STEPS),
  tier("upper", [corner + 6, WALL_LENGTH - corner - 6], 17.5, 13.6, 17, [0.82, 0.46, 0.003]),
  // Corners, alleys behind the bullpens, and the seats beside the batter's eye.
  tier("bleacher", [fenceAt(0.67), corner], 1.2, 2.5, 20, BLEACHER_STEPS),
  tier("bleacher", [WALL_LENGTH - corner, fenceAt(-0.67)], 1.2, 2.5, 20, BLEACHER_STEPS),
  tier("bleacher", right(0.43, 0.67), 10.2, 3.6, 13, BLEACHER_STEPS),
  tier("bleacher", left(0.43, 0.67), 10.2, 3.6, 13, BLEACHER_STEPS),
  tier("bleacher", right(0.2, 0.43), 3.4, 3.1, 17, BLEACHER_STEPS),
  tier("bleacher", left(0.2, 0.43), 3.4, 3.1, 15, BLEACHER_STEPS),
  // A second deck in right field only, which gives the park its lopsided skyline.
  tier("porch", right(0.45, 0.76), 21.5, 13.2, 9, [0.82, 0.46, 0.003]),
];

/** Points along a row, or anything else that follows the wall at a fixed offset. */
export const rowPath = (from: number, to: number, out: number, step = 1.6): GroundPoint[] =>
  stops(from, to, step).map((u) => offsetPoint(u, out));

const pathLength = (points: readonly GroundPoint[]): number =>
  points.slice(1).reduce((sum, [x, z], i) => {
    const [px, pz] = points[i] as GroundPoint;
    return sum + Math.hypot(x - px, z - pz);
  }, 0);

const overDugout = (from: number, to: number): boolean =>
  ([0, 1] as const).some((team) => {
    const centre = dugoutCentre(team);
    return to > centre - DUGOUT.length / 2 && from < centre + DUGOUT.length / 2;
  });

const rowsOf = (t: Tier, from: number, to: number): Row[] => {
  const rows: Row[] = [];
  let y = t.baseHeight;
  for (let index = 0; index < t.rows; index++) {
    rows.push({ index, out: t.start + index * t.tread, y });
    y += t.rise + index * t.riseGrowth;
  }
  if (t.name !== "lower" || !overDugout(from, to)) return rows;
  return rows.filter((r) => r.out > DUGOUT.back + 0.5);
};

/** Section edges, with one falling exactly on each end of the dugouts. */
const edgesOf = (t: Tier): number[] => {
  const marks = [t.from, t.to];
  if (t.name === "lower") {
    for (const team of [0, 1] as const) {
      const centre = dugoutCentre(team);
      marks.push(centre - DUGOUT.length / 2 - 0.4, centre + DUGOUT.length / 2 + 0.4);
    }
  }
  if (t.name !== "bleacher" && t.name !== "porch") {
    marks.push(HOME_PLATE_U - 3.2, HOME_PLATE_U + 3.2);
  }
  marks.sort((a, b) => a - b);
  return marks.flatMap((m, i) => {
    const next = marks[i + 1];
    if (next === undefined) return [m];
    const width = pathLength(rowPath(m, next, t.start + (t.rows * t.tread) / 2));
    return stops(m, next, (next - m) / Math.ceil(width / SECTION_WIDTH)).slice(0, -1);
  });
};

const buildSections = (): Section[] => {
  const sections: Section[] = [];
  for (const t of TIERS) {
    const edges = edgesOf(t);
    edges.slice(1).forEach((to, i) => {
      const from = edges[i] as number;
      const rows = rowsOf(t, from, to);
      const first = rows[0] as Row;
      const last = rows[rows.length - 1] as Row;
      const [x, z] = offsetPoint((from + to) / 2, (first.out + last.out) / 2);
      const y = (first.y + last.y) / 2 + 0.8;
      const far = [from, to].flatMap((u) => [first, last].map((r) => [offsetPoint(u, r.out), r.y]));
      const radius =
        1.6 +
        Math.max(
          ...far.map(([p, h]) => {
            const [px, pz] = p as readonly [number, number];
            return Math.hypot(px - x, pz - z, (h as number) - y);
          }),
        );
      sections.push({ id: sections.length, tier: t, from, to, rows, centre: [x, y, z], radius });
    });
  }
  return sections;
};

export const SECTIONS: readonly Section[] = buildSections();

export interface AislePlace {
  x: number;
  z: number;
  /** Facing the field. */
  yaw: number;
  halfWidth: number;
}

/**
 * The aisle on a section's first side. It straddles the line shared with the section before, or
 * keeps to this side of the line where a tier begins, since nothing is there to stand on.
 */
export const aisleAt = (section: Section, out: number): AislePlace => {
  const [x, z] = offsetPoint(section.from, out);
  const w = wallAt(section.from);
  const yaw = Math.atan2(-w.nx, -w.nz);
  if (section.from !== section.tier.from) return { x, z, yaw, halfWidth: AISLE / 2 };
  const [ax, az] = offsetPoint(section.from + 0.5, out);
  const by = AISLE / 4 / Math.hypot(ax - x, az - z);
  return { x: x + (ax - x) * by, z: z + (az - z) * by, yaw, halfWidth: AISLE / 4 };
};

const seatsInRow = (section: Section, row: Row, seats: Seat[]): void => {
  const steps = stops(section.from, section.to, 0.8);
  const points = steps.map((u) => offsetPoint(u, row.out + 0.42));
  const reach = [0];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]!;
    const [bx, bz] = points[i]!;
    reach.push(reach[i - 1]! + Math.hypot(bx - ax, bz - az));
  }
  const length = reach[reach.length - 1]!;
  const count = Math.floor((length - AISLE) / SEAT_WIDTH);
  const first = (length - count * SEAT_WIDTH) / 2 + SEAT_WIDTH / 2;
  let k = 1;
  for (let place = 0; place < count; place++) {
    const at = first + place * SEAT_WIDTH;
    while (k < reach.length - 1 && reach[k]! < at) k++;
    const t = (at - reach[k - 1]!) / Math.max(1e-6, reach[k]! - reach[k - 1]!);
    const [ax, az] = points[k - 1]!;
    const [bx, bz] = points[k]!;
    const w = wallAt(steps[k - 1]! + (steps[k]! - steps[k - 1]!) * t);
    seats.push({
      section: section.id,
      row: row.index,
      place,
      x: ax + (bx - ax) * t,
      y: row.y,
      z: az + (bz - az) * t,
      yaw: Math.atan2(-w.nx, -w.nz),
    });
  }
};

/** Height of a seated fan's outstretched hands above their row. */
const HANDS = 1.5;
/** Seats by the square of ground they stand over, since plays look for one again and again. */
let nearby: Map<string, Seat[]> | null = null;
const SQUARE = 3;
const squareOf = (x: number, z: number): [number, number] => [
  Math.floor(x / SQUARE),
  Math.floor(z / SQUARE),
];

const seatsAround = (x: number, z: number): Seat[] => {
  if (!nearby) {
    nearby = new Map();
    for (const seat of buildSeats()) {
      const key = squareOf(seat.x, seat.z).join();
      const square = nearby.get(key);
      if (square) square.push(seat);
      else nearby.set(key, [seat]);
    }
  }
  const [i, k] = squareOf(x, z);
  const seats: Seat[] = [];
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = k - 1; b <= k + 1; b++) seats.push(...(nearby.get(`${a},${b}`) ?? []));
  return seats;
};

/** Metres to the side that a ball may be moved to end at a seat; no more than a square. */
const ARM = 2.5;

/** The hands of whoever sits nearest to a spot, or null where there are no seats within reach. */
export const handsNear = (x: number, z: number): readonly [number, number, number] | null => {
  let best: Seat | null = null;
  let closest = ARM;
  for (const seat of seatsAround(x, z)) {
    const metres = Math.hypot(seat.x - x, seat.z - z);
    if (metres >= closest) continue;
    closest = metres;
    best = seat;
  }
  return best && [best.x, best.y + HANDS, best.z];
};

/** Every seat, grouped by section and then row. */
export const buildSeats = (): Seat[] => {
  const seats: Seat[] = [];
  for (const section of SECTIONS) {
    for (const row of section.rows) seatsInRow(section, row, seats);
  }
  return seats;
};
