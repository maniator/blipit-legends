import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";

import { angleOf, BATTERS_EYE, fenceAt, HOME_PLATE_U, offsetPoint } from "../ballpark/layout";
import type { Seat, Section, TierName } from "../ballpark/stands";
import { buildSeats, rowPath, SECTIONS } from "../ballpark/stands";

/** Seats a viewer can choose, how they are named, and where they are on a map. No rendering. */

/** A chosen seat as it is remembered. `row` and `place` are shares, 0 front or left … 1. */
export interface SeatChoice {
  section: number;
  row: number;
  place: number;
}

/** Eyes above the floor of someone sitting up to see. */
const EYE = 1.3;

const DECK: Record<TierName, string> = {
  lower: "Lower deck",
  upper: "Upper deck",
  bleacher: "Bleachers",
  porch: "Right-field porch",
};
const FIRST_NUMBER: Record<TierName, number> = {
  lower: 101,
  upper: 301,
  bleacher: 201,
  porch: 401,
};

/** Section numbers run round each deck, the way a real park numbers them. */
const NUMBERS: readonly number[] = (() => {
  const next = { ...FIRST_NUMBER };
  return SECTIONS.map(({ tier }) => next[tier.name]++);
})();

const sideOf = ([x, , z]: readonly [number, number, number]): string => {
  const angle = angleOf(x, z);
  const off = Math.abs(angle);
  if (off > 2.75) return "behind home plate";
  if (off < 0.2) return "center field";
  if (off < Math.PI / 4) return angle > 0 ? "right field" : "left field";
  return angle > 0 ? "first-base side" : "third-base side";
};

export const sectionName = (section: Section): string =>
  `${NUMBERS[section.id]} · ${DECK[section.tier.name]}, ${sideOf(section.centre)}`;

let bySection: Map<number, Seat[]> | null = null;
const seatsIn = (section: number): readonly Seat[] => {
  bySection ??= buildSeats().reduce((map, seat) => {
    const seats = map.get(seat.section);
    if (seats) seats.push(seat);
    else map.set(seat.section, [seat]);
    return map;
  }, new Map<number, Seat[]>());
  return bySection.get(section) ?? [];
};

const near = <T>(items: readonly T[], share: number): T =>
  items[Math.round(Math.min(1, Math.max(0, share)) * (items.length - 1))]!;

/** The real seat for a choice. Anything out of range becomes the closest seat there is. */
export const seatFor = ({ section, row, place }: SeatChoice): Seat => {
  const { id, rows } = SECTIONS[section] ?? SECTIONS[DEFAULT_SEAT.section]!;
  const { index } = near(rows, row);
  return near(
    seatsIn(id).filter((seat) => seat.row === index),
    place,
  );
};

/** Row numbers start at 1 at the front, also where a dugout takes the first few. */
export const rowNumber = (choice: SeatChoice): number => {
  const { row, section } = seatFor(choice);
  return row - SECTIONS[section]!.rows[0]!.index + 1;
};

/** How finely the row and place sliders move: one step is one row, or one seat. */
export const stepsFor = (choice: SeatChoice): { rows: number; places: number } => {
  const { row, section } = seatFor(choice);
  return {
    rows: SECTIONS[section]!.rows.length - 1,
    places: seatsIn(section).filter((seat) => seat.row === row).length - 1,
  };
};

export const eyeAt = ({ x, y, z, yaw }: Seat): Vec3 => [
  x + Math.sin(yaw) * 0.08,
  y + EYE,
  z + Math.cos(yaw) * 0.08,
];

const sectionAt = (name: TierName, u: number): number => {
  const inTier = SECTIONS.filter(({ tier }) => tier.name === name);
  const away = ({ from, to }: Section) => Math.abs((from + to) / 2 - u);
  return inTier.reduce((a, b) => (away(b) < away(a) ? b : a)).id;
};
/** Running position of the wall nearest a spot on the ground. */
const beside = (x: number, z: number): number =>
  SECTIONS.filter(({ tier }) => tier.name === "lower").reduce(
    (best, { from, to }) => {
      const u = (from + to) / 2;
      const [wx, wz] = offsetPoint(u, 0);
      const metres = Math.hypot(wx - x, wz - z);
      return metres < best.metres ? { u, metres } : best;
    },
    { u: HOME_PLATE_U, metres: Infinity },
  ).u;

/** Good seats for someone who does not want to study a map: front rows, with nobody in the way. */
export const FAVORITE_SEATS: readonly { label: string; seat: SeatChoice }[] = [
  { label: "Behind home plate", seat: { section: sectionAt("lower", HOME_PLATE_U), row: 0, place: 0.25 } }, // prettier-ignore
  { label: "First-base line", seat: { section: sectionAt("lower", beside(30, -8)), row: 0, place: 0.15 } }, // prettier-ignore
  { label: "Third-base line", seat: { section: sectionAt("lower", beside(-30, -8)), row: 0, place: 0.85 } }, // prettier-ignore
  { label: "Upper deck", seat: { section: sectionAt("upper", HOME_PLATE_U + 14), row: 0, place: 0.8 } }, // prettier-ignore
  { label: "Right-field bleachers", seat: { section: sectionAt("bleacher", fenceAt(0.36)), row: 0, place: 0.5 } }, // prettier-ignore
];

export const DEFAULT_SEAT: SeatChoice = FAVORITE_SEATS[1]!.seat;

/** Middle of the stadium's big screen, and the way it faces. */
export const SCREEN: { centre: Vec3; width: number; facing: GroundPoint } = (() => {
  const [x, z] = offsetPoint(fenceAt(-0.315), 21.5);
  const metres = Math.hypot(x, z);
  return { centre: [x, 19.8, z], width: 26, facing: [-x / metres, -z / metres] };
})();
/** Past this angle from straight on, a screen is a sliver. */
const WIDEST = (72 * Math.PI) / 180;

/** Whether somebody in this seat can follow the big screen. */
export const seesScreen = (seat: Seat): boolean => {
  const [dx, dz] = [seat.x - SCREEN.centre[0], seat.z - SCREEN.centre[2]];
  const ahead = dx * SCREEN.facing[0] + dz * SCREEN.facing[1];
  return ahead > Math.cos(WIDEST) * Math.hypot(dx, dz);
};

/** How far the big screen reaches above and below its middle, with the count and the outs. */
const HALF_HEIGHT = 7;
const EYE_WALL = [-1, -0.5, 0, 0.5, 1].map((share) =>
  offsetPoint(fenceAt(share * BATTERS_EYE.half), BATTERS_EYE.out),
);

/** Whether the dark wall in center field stands before part of the big screen. */
export const wallHidesScreen = (seat: Seat): boolean => {
  const [x, y, z] = eyeAt(seat);
  const [cx, cy, cz] = SCREEN.centre;
  return [-1, 1].some((side) => {
    const dx = cx - side * SCREEN.facing[1] * (SCREEN.width / 2) - x;
    const dz = cz + side * SCREEN.facing[0] * (SCREEN.width / 2) - z;
    return EYE_WALL.slice(1).some(([bx, bz], i) => {
      const [ax, az] = EYE_WALL[i]!;
      const [wx, wz] = [bx - ax, bz - az];
      const turn = dx * wz - dz * wx;
      if (Math.abs(turn) < 1e-6) return false;
      const along = ((ax - x) * wz - (az - z) * wx) / turn;
      const across = ((ax - x) * dz - (az - z) * dx) / turn;
      if (along <= 0 || along >= 1 || across < 0 || across > 1) return false;
      return y + (cy - HALF_HEIGHT - y) * along < BATTERS_EYE.top;
    });
  });
};

/** On a map the upper decks move outward, so they do not cover the seats below them. */
const SPREAD: Partial<Record<TierName, number>> = { upper: 7, porch: 7 };

/** A section seen from above, as ground points round its edge. */
export const outline = ({ from, to, rows, tier }: Section): GroundPoint[] => {
  const spread = SPREAD[tier.name] ?? 0;
  const gap = (to - from) * 0.04;
  const edge = (out: number) => rowPath(from + gap, to - gap, out + spread, 4);
  const front = edge(rows[0]!.out);
  return [...front, ...edge(rows[rows.length - 1]!.out + tier.tread).reverse()];
};
