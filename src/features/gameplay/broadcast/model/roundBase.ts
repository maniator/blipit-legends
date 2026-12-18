import { BASES, distanceXZ } from "./field";
import { pose } from "./pose";
import type { BroadcastPlayer, Vec3 } from "./types";

// Parameterize a right-angle corner by distance. Advancing cubic time
// directly makes the runner surge by 16% on the approach and exit.
// All three turns use this shared unit curve, mirrored at the bag.
const apex = 0.74;
const samples = 256;
const arc = new Float64Array(samples + 1);
for (let i = 1; i <= samples; i++) {
  const u = (i - 0.5) / samples;
  const slope = (1 - u) * (1 - 3 * u);
  const across = apex * Math.SQRT1_2 * slope;
  arc[i] = arc[i - 1] + Math.hypot(1 - slope + across, across);
}
function arcTime(fraction: number) {
  const d = fraction * arc[samples];
  let lo = 0,
    hi = samples;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (arc[mid] > d) hi = mid;
    else lo = mid;
  }
  return (lo + (d - arc[lo]) / (arc[hi] - arc[lo])) / samples;
}

/** Two cubic arcs share their tangent at the bag. Widen the route on
 * approach, let the inside shoe plant, then push off up the next line. */
export function roundBase(player: BroadcastPlayer, base: number, delta: number, phase: number) {
  const bag = BASES[base];
  const prior = base === 1 ? player.position : BASES[base - 1];
  const next = BASES[base + 1];
  const a = distanceXZ(prior, bag),
    b = distanceXZ(bag, next);
  const incoming = delta < 0;
  const distance = delta * (incoming ? a : b);
  const span = 6.75;
  // Spread the extra distance around the outside of the turn over the
  // usable straight too. The two 12 m windows never overlap on a leg.
  const approach = 12;
  if (Math.abs(distance) >= approach) return;
  const extra = span * (arc[samples] / samples - 1);
  const covered = Math.abs(distance) * (1 + extra / approach);
  const u = covered < span + extra ? arcTime(covered / (span + extra)) : 1;
  const metres = Math.sign(distance) * (u < 1 ? u * span : covered - extra);
  const px = (bag[0] - prior[0]) / a,
    pz = (bag[2] - prior[2]) / a;
  const nx = (next[0] - bag[0]) / b,
    nz = (next[2] - bag[2]) / b;
  const length = Math.hypot(px + nx, pz + nz);
  const tx = (px + nx) / length,
    tz = (pz + nz) / length;
  const dx = incoming ? px : nx,
    dz = incoming ? pz : nz;
  const turn = metres * (1 - u) ** 2;
  const apexX = apex * tx,
    apexZ = apex * tz;
  const position: Vec3 = [
    bag[0] + metres * dx + (apexX - dx) * turn,
    0,
    bag[2] + metres * dz + (apexZ - dz) * turn,
  ];
  const slope = (1 - u) * (1 - 3 * u);
  const facing: Vec3 = [
    position[0] + dx + (apexX - dx) * slope,
    0,
    position[2] + dz + (apexZ - dz) * slope,
  ];
  return pose(player, {
    position,
    facing,
    motion: "run",
    motionProgress: phase,
    hands:
      Math.abs(distance) < 1
        ? { corner: { base, metres: distance, heading: Math.atan2(tx, tz) } }
        : undefined,
  });
}
