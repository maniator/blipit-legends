import { offsetPoint } from "../layout";
import { SECTIONS } from "../stands";
import { pick } from "../variety";
import { ease } from "./clips";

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
  x: number;
  y: number;
  z: number;
  yaw: number;
  from: string;
  to: string;
  mix: number;
}

/** Ground covered by one full stride of both legs. */
const STRIDE = 1.32;

export const createWalkers = (seed: number, density: number): Walker[] =>
  SECTIONS.flatMap((s) => {
    const walkers: Walker[] = [];
    const t = pick(seed, s.id, 80);
    if (s.tier.name === "lower" && t < 0.55 * density) {
      walkers.push({
        vendor: true,
        body: 12,
        section: s.id,
        pace: 0.62,
        shift: pick(seed, s.id, 81) * 90,
      });
    } else if (t > 1 - 0.6 * density) {
      const body = [1, 5, 8, 2][Math.floor(pick(seed, s.id, 82) * 4)]!;
      walkers.push({
        vendor: false,
        body,
        section: s.id,
        pace: 0.85,
        shift: pick(seed, s.id, 81) * 90,
      });
    }
    return walkers;
  });

/** Where a walker is, as a pure function of time. */
export const stepOf = (w: Walker, time: number): Step => {
  const section = SECTIONS[w.section]!;
  const { rows, tier } = section;
  const length = (rows.length - 1) * tier.tread;
  // A vendor stops to sell every few rows; everyone else pauses only at the ends.
  const legs = w.vendor ? 4 : 1;
  const walk = length / legs / w.pace;
  const rest = w.vendor ? 6.5 : 14;
  const cycle = (walk + rest) * legs;
  const at = (((time + w.shift) % (cycle * 2)) + cycle * 2) % (cycle * 2);
  const upward = at < cycle;
  const local = upward ? at : at - cycle;
  const leg = Math.min(legs - 1, Math.floor(local / (walk + rest)));
  const into = local - leg * (walk + rest);
  const moving = into < walk;
  const covered = ((leg + Math.min(1, into / walk)) / legs) * length;
  const along = upward ? covered : length - covered;
  const row = Math.min(rows.length - 1, Math.floor(along / tier.tread));
  const next = Math.min(rows.length - 1, row + 1);
  const part = along / tier.tread - row;
  const low = rows[row]!;
  const y = low.y + (rows[next]!.y - low.y) * ease((part - 0.3) / 0.7);
  const [x, z] = offsetPoint(section.from, low.out + 0.3 + part * tier.tread);
  const [fx, fz] = offsetPoint(section.from, low.out + 2);
  const heading = Math.atan2(fx - x, fz - z) + (upward ? 0 : Math.PI);
  const prefix = w.vendor ? "vend" : "walk";
  if (!moving) {
    // Turn to face the seats, call out, then set off again.
    const pause = into - walk;
    const calling = w.vendor && pause > 1.4 && pause < 3.6;
    const away = ease((pause - rest + 0.8) / 0.8);
    // At either end of the aisle, carry on around to face back the way they came.
    const turn = ease(pause / 0.8) * 1.4 + away * (leg === legs - 1 ? Math.PI - 1.4 : -1.4);
    const still = w.vendor ? "vend_stand" : "stand";
    const swell = calling ? ease((pause - 1.4) / 0.4) - ease((pause - 3.2) / 0.4) : 0;
    return {
      x,
      y,
      z,
      yaw: heading + turn,
      from: still,
      to: w.vendor ? "vend_call" : still,
      mix: swell,
    };
  }
  const phase = ((covered / STRIDE) * 4) % 4;
  const key = Math.floor(phase);
  return {
    x,
    y,
    z,
    yaw: heading,
    from: `${prefix}_${key}`,
    to: `${prefix}_${(key + 1) % 4}`,
    mix: phase - key,
  };
};
