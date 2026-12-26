import { HOME_WHITE, ROAD_GRAY } from "@blipit/league";
import { Color } from "three";

import { inkOn } from "../../ink";
import type { QualityLevel, TeamLook } from "../../types";
import { type Seat, SECTIONS } from "../stands";
import { between, choose, chooseWeighted, pick } from "../variety";
import { type Build, buildOf } from "./builds";

/** Decides who sits where and what they look like. Everything follows from the park's identity. */

export const Pattern = {
  plain: 0,
  jersey: 1,
  stripes: 2,
  flannel: 3,
  jacket: 4,
  logo: 5,
  pinstripe: 6,
  /** The shirt they were photographed in. */
  own: 7,
  sweater: 8,
} as const;

export interface Person {
  seat: Seat;
  body: number;
  /** Which club they support, or null for people just enjoying the day. */
  supports: 0 | 1 | null;
  /** Wearing the club's colours. */
  loyal: boolean;
  /** 0 sleepy … 1 first on their feet. */
  energy: number;
  /** Friends share a number and tend to react together. */
  party: number;
  /** A friend to talk to: 1 on the person's left, -1 on the right, 0 nobody. */
  friend: -1 | 0 | 1;
  cap: boolean;
  shades: boolean;
  finger: boolean;
  pattern: number;
  /** Index into the supported club’s fan shirts. */
  player?: number;
  scale: number;
  headWidth: number;
  build: Build;
  colors: { shirt: Color; trim: Color; cap: Color };
}

/** Bodies in `crowd.bin`, in order. */
export const BODIES = { man: [0, 1, 2, 3, 4, 5, 6], oldMan: 7, woman: [8, 9, 10, 11, 12, 13], oldWoman: 14, teenBoy: [4, 5, 6], teenGirl: [8, 10, 11], boy: 15, girl: 16, vendor: 2 } as const; // prettier-ignore
const isChild = (body: number): boolean => body === BODIES.boy || body === BODIES.girl;
const isWoman = (body: number): boolean =>
  body === BODIES.oldWoman || (BODIES.woman as readonly number[]).includes(body);
/** Bodies whose hair fits under a cap. */
export const CAPPED: ReadonlySet<number> = new Set([2, 3, 4, 7, 15]);

export const ATTENDANCE: Record<QualityLevel, number> = {
  low: 9500,
  medium: 16000,
  high: 18500,
  ultra: 21500,
};

/** What people wear to a game: mostly dark, white, grey and denim, with a bright one here and there. */
const CASUAL = ["#e4e2dc", "#d8d6d0", "#1d2026", "#24272d", "#17191d", "#22304a", "#2a3a58", "#4a5a70", "#6f8199", "#8f9296", "#5c5f63", "#3f4238", "#5a2a2c", "#33493d", "#a89a80", "#6b5a48", "#8fa3b8", "#b9663c", "#7d3b52", "#c9a94e"]; // prettier-ignore
type Party = readonly number[];
const { man, woman, oldMan, oldWoman, teenBoy, teenGirl, boy, girl } = BODIES;

const partyOf = (seed: number, n: number): Party => {
  const p = (channel: number): number => pick(seed, n, channel);
  const adult = (c: number): number => choose(p(c) < 0.52 ? man : woman, p(c + 1));
  const child = (c: number): number => (p(c) < 0.5 ? boy : girl);
  switch (chooseWeighted([14, 24, 20, 20, 8, 10, 4], p(0))) {
    case 0:
      return [adult(1)];
    case 1:
      return p(1) < 0.8 ? [choose(man, p(2)), choose(woman, p(3))] : [adult(2), adult(4)];
    case 2: {
      const kids = p(1) < 0.45 ? [child(2)] : [child(2), child(3)];
      return p(4) < 0.7 ? [choose(man, p(5)), ...kids, choose(woman, p(6))] : [adult(5), ...kids];
    }
    case 3:
      return Array.from({ length: 2 + Math.floor(p(1) * 4) }, (_, i) => adult(10 + i * 2));
    case 4:
      return p(1) < 0.7 ? [oldMan, oldWoman] : [oldMan, child(2)];
    case 5:
      return Array.from({ length: 2 + Math.floor(p(1) * 3) }, (_, i) =>
        choose(p(20 + i) < 0.5 ? teenBoy : teenGirl, p(24 + i)),
      );
    default:
      return [adult(1), oldWoman, child(3)];
  }
};

/** Chance that a seat is taken: best near home plate and low down, thin in the far corners. */
const demand = (seat: Seat, fill: number): number => {
  const section = SECTIONS[seat.section]!;
  const near = 1 - Math.min(1, Math.hypot(seat.x, seat.z) / 175);
  const bias = { lower: 0.3, upper: -0.16, bleacher: 0.24, porch: 0.2 }[section.tier.name];
  const depth = (seat.row / section.tier.rows) * 0.14;
  // Smaller crowds gather where the pitching camera looks.
  const pull = near ** 3 * 0.5 * Math.min(0.6, Math.max(0, 0.6 - fill));
  return Math.min(0.985, Math.max(0.12, fill + bias + near * 0.2 + pull - depth - 0.02));
};

/** The `fill` that sells the wanted share of seats once every section's pull is counted. */
const fillFor = (seats: readonly Seat[], share: number): number => {
  const sample = seats.filter((_, i) => i % 29 === 0);
  let [low, high] = [-1, 1.5];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    const sold = sample.reduce((sum, seat) => sum + demand(seat, middle), 0) / sample.length;
    if (sold < share) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
};

const allegiance = (seed: number, party: number, seat: Seat): 0 | 1 | null => {
  // Travelling fans gather behind their own dugout, on the third-base side.
  const visitors = seat.x < -12 && seat.z > -30 && seat.y < 9 ? 0.5 : 0.09;
  const t = pick(seed, party, 30);
  return t < visitors ? 0 : t < visitors + (1 - visitors) * 0.84 ? 1 : null;
};

const dress = (
  seed: number,
  i: number,
  body: number,
  supports: 0 | 1 | null,
  teams: readonly [TeamLook, TeamLook],
) => {
  // prettier-ignore
  const p = (channel: number): number => pick(seed, i, channel);
  const loyal = supports !== null && p(40) < (supports === 0 ? 0.6 : 0.34);
  const team = supports === null ? null : teams[supports];
  const casual = new Color(choose(CASUAL, p(41)));
  let shirt = casual;
  let trim = new Color(choose(CASUAL, p(42)));
  let pattern: number = choose([Pattern.plain, Pattern.plain, Pattern.plain, Pattern.logo, Pattern.stripes, Pattern.flannel, Pattern.jacket, Pattern.jacket], p(43)); // prettier-ignore
  let player: number | undefined;
  const club = team?.fanColors ?? team;
  if (loyal && team && club) {
    const visitors = teams[0].fanColors ?? teams[0];
    const home = teams[1].fanColors ?? teams[1];
    const cloth = choose(
      [visitors.primary, visitors.secondary, home.primary, home.secondary, HOME_WHITE, ROAD_GRAY],
      p(49),
    );
    const kind = p(44);
    shirt = new Color(cloth);
    trim = new Color(inkOn(cloth));
    if (kind < 0.6) {
      pattern = p(45) < 0.2 ? Pattern.pinstripe : Pattern.jersey;
      const count = team.fanShirts?.length ?? 0;
      if (count) player = Math.floor(p(50) * count);
    } else if (kind < 0.8) pattern = Pattern.logo;
    else if (kind < 0.93) pattern = Pattern.sweater;
    else {
      shirt = new Color(p(51) < 0.5 ? club.primary : club.secondary);
      pattern = Pattern.plain;
    }
  }
  if (!loyal && p(39) < 0.5) pattern = Pattern.own;
  if (!loyal) shirt = shirt.clone().multiplyScalar(between(0.78, 1.02, p(46)));
  const capColor = loyal && club ? new Color(p(47) < 0.8 ? club.primary : club.secondary) : new Color(choose(CASUAL, p(48))); // prettier-ignore
  return {
    loyal,
    player,
    pattern,
    cap: CAPPED.has(body) && p(60) < (loyal ? 0.85 : 0.4),
    shades: p(61) < 0.2,
    finger: loyal && p(62) < 0.02,
    colors: { shirt, trim, cap: capColor },
  };
};

/** Two people with the same body are kept at least this far apart, wherever there is a choice. */
const TWINS = 4.2;
const LOOK_BACK = 260;

/** Somebody of the same sort whose double, if any, sits farthest from this seat. */
const unlike = (body: number, seat: Seat, people: readonly Person[]): number => {
  const pool = [man, woman].find((kind) => (kind as Party).includes(body)) as Party | undefined;
  if (!pool) return body;
  const nearest = pool.map(() => Infinity);
  // Seats come row by row, so those near this one are among the last few filled.
  for (let k = people.length - 1; k >= Math.max(0, people.length - LOOK_BACK); k--) {
    const other = people[k]!;
    if (other.seat.section !== seat.section || other.seat.row < seat.row - 4) break;
    const at = pool.indexOf(other.body);
    if (at < 0) continue;
    nearest[at] = Math.min(nearest[at]!, Math.hypot(other.seat.x - seat.x, other.seat.z - seat.z));
  }
  const from = pool.indexOf(body);
  let best = from;
  for (let k = 0; k < pool.length && nearest[best]! < TWINS; k++) {
    const at = (from + k) % pool.length;
    if (nearest[at]! > nearest[best]!) best = at;
  }
  return pool[best]!;
};

export const seatCrowd = (
  seats: readonly Seat[],
  seed: number,
  quality: QualityLevel,
  teams: readonly [TeamLook, TeamLook],
): Person[] => {
  const people: Person[] = [];
  const fill = fillFor(seats, ATTENDANCE[quality] / seats.length);
  let party = 0;
  let i = 0;
  while (i < seats.length) {
    const first = seats[i]!;
    party++;
    const members = partyOf(seed, party);
    // A party arrives or stays home together; the average size keeps the total on target.
    if (pick(seed, party, 31) > demand(first, fill)) {
      i += Math.max(1, Math.round(members.length * between(0.5, 1.4, pick(seed, party, 32))));
      continue;
    }
    const supports = allegiance(seed, party, first);
    const start = people.length;
    for (const member of members) {
      const seat = seats[i];
      if (!seat || seat.section !== first.section || seat.row !== first.row) break;
      const body = unlike(member, seat, people);
      const p = (channel: number): number => pick(seed, i, channel);
      const build = buildOf(seed, i, { child: isChild(body), woman: isWoman(body) });
      people.push({
        seat,
        body,
        supports,
        party,
        friend: 0,
        energy: Math.min(
          1,
          Math.max(0, between(0.1, 1, p(33)) * 0.7 + pick(seed, party, 34) * 0.35),
        ),
        scale: between(0.97, 1.03, p(35)),
        // A heavier person has a rounder face too.
        headWidth: between(0.95, 1.05, p(36)) + 0.03 * build.girth,
        build,
        ...dress(seed, i, body, supports, teams),
      });
      i++;
    }
    for (let k = start; k < people.length - 1; k++) {
      // Seats run left to right as seen by the people in them, or the reverse; measure it.
      const a = people[k]!.seat;
      const b = people[k + 1]!.seat;
      const left = (b.x - a.x) * Math.cos(a.yaw) - (b.z - a.z) * Math.sin(a.yaw) > 0;
      people[k]!.friend = left ? 1 : -1;
      if (k + 1 === people.length - 1) people[k + 1]!.friend = left ? -1 : 1;
    }
    i += pick(seed, party, 38) < 0.3 ? 1 : 0;
  }
  return people;
};
