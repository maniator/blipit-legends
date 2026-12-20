import { type Assignment, relative } from "./defensiveStance";
import { distanceXZ, HOME, interpolate } from "./field";
import { easeBetween } from "./pitchMotion";
import type { BroadcastPlay, Vec3 } from "./types";

/** On a long hit, the middle infielder runs out to line up the throw.
 * Stop the illustration at the cutoff. Nothing in this event confirms
 * an attempt at a base or a second throw from the infield. */
export function outfieldReturn(play: BroadcastPlay, collector: Assignment): Assignment[] {
  if (
    !collector.run ||
    collector.releaseAt ||
    (play.kind !== "double" && play.kind !== "triple") ||
    play.walkOff
  )
    return [collector];
  const slot = collector.pocket[0] > 0 ? "SS" : "2B";
  const player = play.before.players.find(
    (p) => p.role === "fielder" && p.slot === slot && p.id !== collector.player.id,
  );
  if (!player) return [collector];
  const pocket = interpolate(HOME, collector.pocket, 0.54);
  pocket[1] = 1.32;
  if (distanceXZ(player.position, pocket) > 36) return [collector];

  // At Realistic pace these windows both allow 1.55 s in the air, plus
  // time to gather, turn from the fence and step toward the cutoff.
  const releaseAt = collector.catchAt + 0.03;
  const catchAt = releaseAt + (play.kind === "triple" ? 0.052 : 0.077);
  return [
    { ...collector, releaseAt, throwTo: pocket },
    {
      player,
      source: collector.pocket,
      pocket,
      motion: "catch",
      catchAt,
      cutoffAt: collector.catchAt,
    },
  ];
}

/** Carry the web ahead of the last stride. Lower it between the knees,
 * then move across to the ball as the fielder settles into the pickup. */
export function approachRoll(plant: Vec3, pocket: Vec3, facing: number, reach: number): Vec3 {
  const open = relative(plant, facing, {
    height: 1.025,
    forward: 0.87 - 0.64 * easeBetween(reach, 0.55, 0.86),
  });
  const glove = interpolate(open, pocket, reach);
  const sin = Math.sin(facing);
  const cos = Math.cos(facing);
  const lateral = (glove[0] - plant[0]) * cos - (glove[2] - plant[2]) * sin;
  const inside = lateral * easeBetween(reach, 0.26, 0.62) * (1 - easeBetween(reach, 0.65, 0.9));

  // Get under the last hop and sweep forward into it. A straight
  // descent catches a rising roller on the fingertips above the pocket.
  const lower = easeBetween(reach, 0.59, 0.95);
  const draw = 0.052 * lower * (1 - easeBetween(reach, 0.875, 1));
  glove[1] += lower * (pocket[1] - glove[1]);
  glove[0] -= inside * cos + draw * sin;
  glove[2] += inside * sin - draw * cos;
  return glove;
}
