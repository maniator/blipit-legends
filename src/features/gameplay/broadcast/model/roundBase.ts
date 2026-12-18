import { BASES, distanceXZ } from "./field";
import { pose } from "./pose";
import type { BroadcastPlayer, Vec3 } from "./types";

/** Two cubic arcs share their tangent at the bag. Widen the route on
 * approach, let the inside shoe plant, then accelerate up the next line.
 * Both ends meet the straight segments at the same velocity. */
export function roundBase(player: BroadcastPlayer, base: number, delta: number, phase: number) {
  const bag = BASES[base];
  const prior = base === 1 ? player.position : BASES[base - 1];
  const next = BASES[base + 1];
  const a = distanceXZ(prior, bag),
    b = distanceXZ(bag, next);
  const incoming = delta < 0;
  const metres = delta * (incoming ? a : b);
  const span = 6.75;
  if (Math.abs(metres) >= span) return;
  const u = Math.abs(metres) / span;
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
  // Shorten the stride while changing direction, then push off the pad.
  const apexX = 0.78 * tx,
    apexZ = 0.78 * tz;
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
      Math.abs(metres) < 1 ? { corner: { base, metres, heading: Math.atan2(tx, tz) } } : undefined,
  });
}
