import { Color } from "three";

import type { QualityLevel, TeamLook } from "../../types";
import { type Seat, SECTIONS } from "../stands";
import { between, choose, chooseWeighted, pick } from "../variety";

/** Decides who sits where and what they look like. Everything follows from the park's identity. */

export const Pattern = {
  plain: 0,
  jersey: 1,
  stripes: 2,
  flannel: 3,
  jacket: 4,
  logo: 5,
  pinstripe: 6,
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
  hair: number;
  cap: boolean;
  shades: boolean;
  finger: boolean;
  pattern: number;
  sleeve: number;
  trousers: number;
  bag: number;
  beard: number;
  scale: number;
  headWidth: number;
  headLength: number;
  colors: { shirt: Color; trim: Color; trousers: Color; skin: Color; hair: Color; cap: Color };
}

/** Bodies in `crowd.bin`, in order. */
export const BODIES = { man: [0, 1, 2], oldMan: 3, woman: [4, 5, 6], oldWoman: 7, teenBoy: 8, teenGirl: 9, boy: 10, girl: 11, vendor: 12 } as const; // prettier-ignore

export const ATTENDANCE: Record<QualityLevel, number> = {
  low: 9500,
  medium: 16000,
  high: 18500,
  ultra: 21500,
};

const SKIN = [
  "#f0c9ad",
  "#e5b592",
  "#d9a27c",
  "#c68b62",
  "#a96f49",
  "#8a5636",
  "#6b4029",
  "#4d2d1e",
];
const HAIR = ["#17120f", "#2a1b13", "#3f2818", "#5b3a20", "#7e5a33", "#b08a52", "#8a3f20"];
const GRAY = ["#8d8b88", "#b9b7b3", "#dcdad6", "#6d6a67"];
const CASUAL = ["#e9e6df", "#2b2e33", "#5d6a78", "#8a2f2f", "#365a45", "#c9b48a", "#7a8fa8", "#444a3c", "#b46a45", "#d9d3c4", "#59405e", "#a8adb1", "#d8b04c", "#6e8f7a"]; // prettier-ignore
const LEGWEAR = [
  "#27344c",
  "#3a4a66",
  "#1d2026",
  "#8a7a5e",
  "#4c4f52",
  "#5a6d8c",
  "#b3a688",
  "#2f3a30",
];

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
        p(20 + i) < 0.5 ? teenBoy : teenGirl,
      );
    default:
      return [adult(1), oldWoman, child(3)];
  }
};

/** Chance that a seat is taken: best near home plate and low down, thin in the far corners. */
const demand = (seat: Seat, fill: number): number => {
  const section = SECTIONS[seat.section]!;
  const near = 1 - Math.min(1, Math.hypot(seat.x, seat.z) / 175);
  const bias = { lower: 0.24, upper: -0.16, bleacher: 0.12, porch: 0.02 }[section.tier.name];
  const depth = (seat.row / section.tier.rows) * 0.14;
  // Smaller crowds gather where the pitching camera looks.
  const pull = near ** 3 * 0.5 * Math.min(0.6, Math.max(0, 0.6 - fill));
  return Math.min(0.955, Math.max(0.12, fill + bias + near * 0.2 + pull - depth - 0.02));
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
  const loyal = supports !== null && p(40) < (supports === 0 ? 0.82 : 0.62);
  const team = supports === null ? null : teams[supports];
  const casual = new Color(choose(CASUAL, p(41)));
  let shirt = casual;
  let trim = new Color(choose(CASUAL, p(42)));
  let pattern: number = choose([Pattern.plain, Pattern.plain, Pattern.plain, Pattern.logo, Pattern.stripes, Pattern.flannel, Pattern.jacket, Pattern.jacket], p(43)); // prettier-ignore
  if (loyal && team) {
    const primary = new Color(team.primary);
    const white = new Color(team.home ? "#eeebe4" : "#b9bcc0");
    const kind = p(44);
    if (kind < 0.42)
      [shirt, trim, pattern] = [white, primary, p(45) < 0.25 ? Pattern.pinstripe : Pattern.jersey];
    else if (kind < 0.62) [shirt, trim, pattern] = [primary, new Color("#f1eee6"), Pattern.jersey];
    else if (kind < 0.88)
      [shirt, trim, pattern] = [primary, new Color(team.secondary), Pattern.logo];
    else [shirt, trim, pattern] = [primary, new Color(team.secondary), Pattern.jacket];
  }
  shirt = shirt.clone().multiplyScalar(between(0.78, 1.02, p(46)));
  const warm = pattern === Pattern.jacket || pattern === Pattern.flannel;
  const capColor = loyal && team ? new Color(p(47) < 0.8 ? team.primary : team.secondary) : new Color(choose(CASUAL, p(48))); // prettier-ignore
  const old = body === oldMan || body === oldWoman;
  const feminine = [4, 5, 6, 7, 9, 11].includes(body);
  const skin = new Color(choose(SKIN, p(49))).multiplyScalar(between(0.9, 1.05, p(50)));
  const hair = new Color(
    old && p(51) < 0.85 ? choose(GRAY, p(52)) : choose(HAIR, p(52) ** (skin.r < 0.3 ? 3 : 1)),
  );
  const grown = [0, 1, 2, 3].includes(body);
  return {
    loyal,
    pattern,
    sleeve:
      warm || p(53) < 0.12
        ? 0.97
        : feminine
          ? between(0.08, 0.4, p(54))
          : between(0.24, 0.46, p(54)),
    trousers:
      p(55) < 0.42 ? between(feminine ? 0.24 : 0.42, 0.54, p(56)) : between(0.9, 0.99, p(56)),
    bag: warm ? between(0.012, 0.024, p(57)) : between(0.0, 0.012, p(57)),
    beard: grown && p(58) < 0.42 ? between(0.25, 0.95, p(59)) : 0,
    cap: p(60) < (loyal ? 0.6 : 0.24) * (feminine ? 0.55 : 1),
    shades: p(61) < 0.2,
    finger: loyal && p(62) < 0.02,
    hair: Math.floor(p(63) * 3),
    colors: { shirt, trim, trousers: new Color(choose(LEGWEAR, p(64))), skin, hair, cap: capColor },
  };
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
    for (const body of members) {
      const seat = seats[i];
      if (!seat || seat.section !== first.section || seat.row !== first.row) break;
      const p = (channel: number): number => pick(seed, i, channel);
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
        scale: between(0.955, 1.045, p(35)),
        headWidth: between(0.94, 1.06, p(36)),
        headLength: between(0.96, 1.05, p(37)),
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
