import { aisleAt, type Section, SECTIONS } from "../stands";
import { pick } from "../variety";
import { ease } from "./hands";
import { BODIES } from "./people";

/** Vendors and people on their way to the concourse, going up and down the aisles. */

export interface Walker {
  vendor: boolean;
  body: number;
  section: number;
  /** Metres per second along the slope. */
  pace: number;
  shift: number;
}

export interface Step {
  /** Rise of the stairs per metre in the direction this person faces, which the shader applies. */
  slope: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  from: string;
  to: string;
  mix: number;
}

/** Where an ankle goes on a row, as a share of its depth, so the whole foot is below the half step. */
export const FOOTING = 0.18;
/** Standing poses keep their feet this far in front of the origin, clear of a seat. */
const STANCE = 0.12;
const SHIFT = 0.45;

export const createWalkers = (seed: number, density: number): Walker[] =>
  SECTIONS.flatMap((s) => {
    const walkers: Walker[] = [];
    const t = pick(seed, s.id, 80);
    if (s.tier.name === "lower" && t < 0.55 * density) {
      walkers.push({
        vendor: true,
        body: BODIES.vendor,
        section: s.id,
        pace: 0.52,
        shift: pick(seed, s.id, 81) * 90,
      });
    } else if (t > 1 - 0.6 * density) {
      const body = [6, 9, 5, 8][Math.floor(pick(seed, s.id, 82) * 4)]!;
      walkers.push({
        vendor: false,
        body,
        section: s.id,
        pace: 0.68,
        shift: pick(seed, s.id, 81) * 90,
      });
    }
    return walkers;
  });

/** Height of the ramp that touches the aisle at every footing, halfway steps included. */
const climb = (section: Section, along: number): { out: number; y: number; slope: number } => {
  const { rows, tier } = section;
  const row = Math.min(rows.length - 2, Math.max(0, Math.floor(along)));
  const low = rows[row]!;
  const rise = rows[row + 1]!.y - low.y;
  return {
    out: low.out + (along - row + FOOTING) * tier.tread,
    y: low.y + rise * (along - row),
    slope: rise / tier.tread,
  };
};

/** Where a walker is, as a pure function of time. Distances along the aisle count in rows. */
export const stepOf = (w: Walker, time: number): Step => {
  const section = SECTIONS[w.section]!;
  const { rows, tier } = section;
  const top = rows.length - 1;
  // A vendor stops to sell every few rows; everyone else pauses only at the ends.
  const stops = w.vendor ? [0, 0.25, 0.5, 0.75, 1].map((s) => Math.round(s * top)) : [0, top];
  const rest = w.vendor ? 6.5 : 14;
  const walk = (top * tier.tread) / w.pace;
  const half = walk + rest * (stops.length - 1);
  const at = (((time + w.shift) % (half * 2)) + half * 2) % (half * 2);
  const upward = at < half;
  let into = upward ? at : at - half;
  let leg = 0;
  const stop = (n: number): number => stops[upward ? n : stops.length - 1 - n]!;
  const span = (n: number): number => Math.abs(stop(n + 1) - stop(n));
  const lasts = (n: number): number => (span(n) * tier.tread) / w.pace;
  while (leg < stops.length - 2 && into >= lasts(leg) + rest) into -= lasts(leg++) + rest;
  const covered = Math.min(span(leg), (into * w.pace) / tier.tread);
  const along = stop(leg) + (upward ? covered : -covered);
  const { out, y, slope } = climb(section, along);
  const aisle = aisleAt(section, out);
  const heading = aisle.yaw + (upward ? Math.PI : 0);
  const prefix = w.vendor ? "vend" : "walk";
  const still = w.vendor ? "vend_stand" : "stand_stairs";
  const pause = into - lasts(leg);

  // Every row is one full stride, so whole rows always find a foot planted under the hips.
  const phase = (1 + covered * 4) % 4;
  const key = Math.floor(phase + 1e-6);
  if (pause < 0) {
    const tilt = upward ? slope : -slope;
    const { x, z } = aisle;
    const next = `${prefix}_${(key + 1) % 4}`;
    return { x, y, z, yaw: heading, slope: tilt, from: `${prefix}_${key % 4}`, to: next, mix: Math.max(0, phase - key) }; // prettier-ignore
  }

  // Settle onto both feet, turn to face the seats, call out, turn back and set off again.
  const settled = ease(pause / SHIFT) - ease((pause - rest + SHIFT) / SHIFT);
  const away = ease((pause - rest + 0.8 + SHIFT) / 0.8);
  // At either end of the aisle, carry on around to face back the way they came.
  const turn = ease((pause - SHIFT) / 0.8) * 1.4 + away * (leg === stops.length - 2 ? Math.PI - 1.4 : -1.4); // prettier-ignore
  const yaw = heading + turn;
  const calling = w.vendor && pause > 1.4 && pause < 3.6;
  const place = {
    x: aisle.x - Math.sin(yaw) * STANCE * settled,
    y,
    z: aisle.z - Math.cos(yaw) * STANCE * settled,
    yaw,
    slope: 0,
  };
  if (calling) {
    const swell = ease((pause - 1.4) / 0.4) - ease((pause - 3.2) / 0.4);
    return { ...place, from: still, to: "vend_call", mix: swell };
  }
  return { ...place, from: `${prefix}_1`, to: still, mix: settled };
};
