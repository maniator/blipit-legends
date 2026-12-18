import { clamp01, distanceXZ, HOME, interpolate } from "./field";
import type { Vec3 } from "./types";

/** The park's 315-foot lines and 400-foot center, in field meters. */
export const wallRadius = (angle: number) =>
  121.92 - 25.91 * (Math.abs(angle) / (Math.PI / 4)) ** 1.7;

export interface TurfRun {
  landing: Vec3;
  pocket: Vec3;
  carom?: { point: Vec3; fraction: number };
}

/** Project a loose ball along its own heading before selecting a defender.
 * At the padding, lose more normal speed than tangential speed. The
 * curved fence sends a ball in the alley toward the middle of the park. */
export function rollFrom(
  landing: Vec3,
  { carry, height }: { carry: number; height: number },
): TurfRun {
  const angle = Math.atan2(landing[0], landing[2]);
  const radius = distanceXZ(HOME, landing);
  const x = Math.sin(angle),
    z = Math.cos(angle);
  // Half of the pad depth, the ball radius and the chord inset.
  const fence = wallRadius(angle) - 0.29;
  const extra = radius + carry - fence;
  if (extra < 0) {
    return { landing, pocket: [landing[0] + x * carry, height, landing[2] + z * carry] };
  }
  const point: Vec3 = [x * fence, landing[1], z * fence];
  const slope = (wallRadius(angle + 0.001) - wallRadius(angle - 0.001)) / (0.002 * fence);
  const normal = 1 / Math.hypot(1, slope);
  const nx = (x - z * slope) * normal,
    nz = (z + x * slope) * normal;
  const impulse = (0.64 + 0.42) * (x * nx + z * nz);
  return {
    landing,
    carom: { point, fraction: (fence - radius) / carry },
    pocket: [
      point[0] + extra * (0.64 * x - impulse * nx),
      height,
      point[2] + extra * (0.64 * z - impulse * nz),
    ],
  };
}

const hop = (t: number, height: number) => 4 * height * t * (1 - t);

/** A chopped ball drops first, then takes successively shorter hops. */
export function groundHeight(t: number, { from, soft }: { from: number; soft: boolean }) {
  const drop = soft ? 0.19 : 0.105;
  if (t < drop) return from + (0.045 - from) * (t / drop) + hop(t / drop, 0.057);
  const u = clamp01((t - drop) / (1 - drop));
  if (soft) {
    if (u < 0.36) return 0.045 + hop(u / 0.36, 0.19);
    if (u < 0.59) return 0.045 + hop((u - 0.36) / 0.23, 0.074);
    return 0.045 + hop(clamp01((u - 0.59) / 0.14), 0.027);
  }
  if (u < 0.42) return 0.045 + hop(u / 0.42, 0.58);
  if (u < 0.75) return 0.045 + hop((u - 0.42) / 0.33, 0.36);
  return 0.045 + hop((u - 0.75) / 0.25, 0.205);
}

/** Rebounds die out into a roll. The last few centimeters enter the
 * pocket just above the grass, without bending the path toward a glove. */
export function sampleRoll(run: TurfRun, progress: number, seconds: number, ground: boolean) {
  const { landing, pocket, carom } = run;
  const t = clamp01(progress);
  const d = t + 0.57 * t * (1 - t);
  const ball = !carom
    ? interpolate(landing, pocket, d)
    : d <= carom.fraction
      ? interpolate(landing, carom.point, d / carom.fraction)
      : interpolate(carom.point, pocket, (d - carom.fraction) / (1 - carom.fraction));
  const elapsed = t * seconds;
  const u = elapsed / (ground ? 0.39 : 0.88);
  const rise = ground ? 0.16 : 0.86;
  const bounce =
    u < 1
      ? hop(u, rise)
      : u < 1.56
        ? hop((u - 1) / 0.56, rise * 0.31)
        : hop(clamp01((u - 1.56) / 0.31), rise * 0.096);
  ball[1] = landing[1] + bounce + (pocket[1] - landing[1]) * clamp01(1 - (seconds - elapsed) / 0.1);
  return ball;
}
