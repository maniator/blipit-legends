import type { Assignment } from "./defensiveStance";
import { distanceXZ, HOME, interpolate } from "./field";
import type { BroadcastPlay } from "./types";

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
