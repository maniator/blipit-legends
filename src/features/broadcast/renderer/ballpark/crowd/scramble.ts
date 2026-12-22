import type { Vec3 } from "@feat/broadcast/field/geometry";

import type { Seat } from "../stands";
import { choose, pick } from "../variety";
import { type Reaction, SETTLE } from "./behavior";
import type { Clip, Moment } from "./clips";
import { hold } from "./clips";
import { ease } from "./hands";

/** Fans getting up for a ball that is about to land among them, and fighting over it afterwards. */

export interface Chaser {
  reaction: Reaction;
  /** Metres moved along the row, to this person's own left. */
  shift(time: number): number;
}

/** Everyone this close to where it lands takes part; beyond `GRABS` they only stand and look. */
const REACH = 3.4;
const GRABS = 1.9;
const HANDS = 1.5;
/** How many get down on the floor for a loose ball; the rest have no room to. */
const DIVERS = 4;
/** Seconds before it lands that the quickest are out of their seats. */
export const NOTICE = 1.9;
const CELEBRATION = 4.5;
/** Room each person keeps along a row once they have crowded together. */
const ELBOWS = 0.36;

type Key = readonly [at: number, pose: string];

/** Eases through poses at set times after the news. */
const keyed = (keys: readonly Key[]): Clip => ({
  home: keys[0]![1],
  last: keys.at(-1)![1],
  standing: true,
  play: (_t, _tempo, news): Moment => {
    let i = 0;
    while (i < keys.length - 1 && news >= keys[i + 1]![0]) i++;
    const [, from] = keys[i]!;
    const next = keys[i + 1];
    if (!next) return hold(from);
    // Hold each pose, then change over quickly just before the next one is due.
    return { ...hold(from), to: next[1], mix: ease((news - next[0] + 0.34) / 0.34) };
  },
});

interface Fan {
  i: number;
  seat: Seat;
  metres: number;
  /** Metres to the ball along the row, positive to their own left. */
  aside: number;
}

interface Landing {
  spot: Vec3;
  /** On the same clock as `starts`. */
  lands: number;
  /** When the first of them get up. */
  starts: number;
  seed: number;
  /** Leaves out some people altogether. */
  mayJoin?: (seat: Seat) => boolean;
}

/** What each person near a landing ball does, by their number. */
export const planScramble = (
  people: readonly { seat: Seat }[],
  { spot, lands, starts: at, seed, mayJoin }: Landing,
): Map<number, Chaser> => {
  const [x, y, z] = spot;
  const fans: Fan[] = [];
  people.forEach(({ seat }, i) => {
    const dx = x - seat.x;
    const dz = z - seat.z;
    const metres = Math.hypot(dx, dz);
    if (metres > REACH || Math.abs(seat.y + HANDS - y) > 2) return;
    if (mayJoin && !mayJoin(seat)) return;
    fans.push({ i, seat, metres, aside: dx * Math.cos(seat.yaw) - dz * Math.sin(seat.yaw) });
  });
  fans.sort((a, b) => a.metres - b.metres);

  const land = lands - at;
  const p = (channel: number): number => pick(seed, Math.round(x * 100), channel);
  const clean = p(1) < 0.45;
  const loose = clean ? 0.15 : 1.5 + p(2) * 1.2;
  const back = lands + loose + 1.7;
  const crowded = new Map<string, number>();
  const plan = new Map<number, Chaser>();
  fans.forEach(({ i, seat, metres, aside }, rank) => {
    const own = (channel: number): number => pick(seed, i, channel);
    // The farther away, the fewer bother to get up.
    const winner = rank === 0;
    if (!winner && metres > GRABS && own(10) > 0.75 * (1 - (metres - GRABS) / (REACH - GRABS)))
      return;
    const grabs = winner || metres < GRABS;
    const up = grabs ? "clap_high_open" : "stand";
    const keys: Key[] = [[0, up]];
    if (!clean && rank < DIVERS) {
      const dive = land + 0.3 + own(3) * 0.3;
      for (let k = 0; dive + k * 0.55 < land + loose; k++)
        keys.push([dive + k * 0.55, (k + rank) % 2 ? "stoop_right" : "stoop_left"]);
    }
    const seconds = land + loose + (winner ? CELEBRATION : 2.4 + own(7) * 3.2);
    const lag = own(8) * 0.25 + metres * 0.08;
    const settled = land + loose + 0.35 + (winner ? 0 : own(4) * 0.5);
    if (winner) keys.push([settled, "ball_up"]);
    else if (own(5) < 0.5) {
      for (let k = 0; k < 9; k++)
        keys.push([settled + k * 0.36, k % 2 ? "stand_clap_shut" : "stand_clap_open"]);
    } else {
      const sorry = choose(["palms_out", "hands_on_head", "stand_hips", "stand_folded", "stand"], own(6)); // prettier-ignore
      keys.push([settled, sorry], [settled + 1 + own(9) * 1.5, "stand"]);
    }

    // People on the same side of the ball in one row end up shoulder to shoulder, in order.
    const side = Math.sign(aside) || 1;
    const line = `${seat.section}:${seat.row}:${side}`;
    const before = crowded.get(line) ?? 0;
    crowded.set(line, before + 1);
    const stops = winner ? 0 : ELBOWS * (before + 0.8);
    const by = grabs ? side * Math.min(1.3, Math.max(0, Math.abs(aside) - stops)) : 0;
    plan.set(i, {
      reaction: {
        kind: "scramble",
        at,
        intensity: 1,
        favors: null,
        // Whatever they would only begin on the way back down is left out.
        part: {
          clip: keyed(keys.filter(([due]) => due <= lag + seconds - SETTLE)),
          lag,
          seconds,
        },
      },
      // Everyone squeezes up and spreads out together, so nobody passes through a neighbour.
      shift: (time) => by * ease((time - at - 0.7) / 0.9) * (1 - ease(time - back)),
    });
  });
  return plan;
};
