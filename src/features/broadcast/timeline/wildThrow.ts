import type { DefensivePosition, GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { BASES, distance, yawToward } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import { bounces, flight, thrown, throwTime } from "@blipit/scene3d/timeline/ballistics";

import { breaksFor, inFrontOf, pursue } from "./fielding";
import { TO_FIRST } from "./recordedPlay";
import type { ScriptDraft } from "./scriptDraft";

/** How far past the bag, and how high, a throw gets away; and how far on it comes to rest. */
const MISSES = { height: 3.1, lands: 7, rests: 11 };
/** Seconds it rolls. */
const ROLLS = 1.6;
/** Seconds from setting off to the hitter's way past the bag, and between the two of them there. */
const CROSSES = 0.3;
const NEAR = 0.6;

/**
 * The throw to first that the simulator says got away: in time, but over the first baseman's
 * glove. He goes up for it and then after it. Returns when somebody has the ball again.
 */
export const throwAway = (
  draft: ScriptDraft,
  {
    from,
    to,
    release,
    contactAt,
  }: { from: DefensivePosition; to: DefensivePosition; release: number; contactAt: number },
): number => {
  const [thrower, catcher] = [draft.get(from), draft.get(to)];
  const bag = BASES[0];
  const spot = inFrontOf(0);
  const start = release - getMotionInfo("field_throw").markers.release! * 0.8;
  const source = thrower.where(start).at;
  const metres = distance(source, bag);
  const breaks = contactAt + breaksFor(0, to);
  const covered = breaks + distance(catcher.setsOffFrom(breaks).at, spot) / 5.6 + 1;
  const passes = Math.max(release + throwTime(metres), covered);

  catcher.go({ t0: breaks, t1: Math.min(passes - 0.6, covered), via: [spot], then: "field_ready" });
  catcher.face(passes - 0.8, source, 0.25);
  catcher.sync({ motion: "field_catch_high", marker: "catch", at: passes });

  thrower.halt(start);
  thrower.face(start, bag, 0.3);
  thrower.sync({ motion: "field_throw", marker: "release", at: release });
  draft.passToHand(from, release);

  // On over the bag, and off toward the stands.
  const along: GroundPoint = [(bag[0] - source[0]) / metres, (bag[1] - source[1]) / metres];
  const beyond = (d: number, y: number): Vec3 => [spot[0] + along[0] * d, y, spot[1] + along[1] * d]; // prettier-ignore
  const down = passes + throwTime(MISSES.lands) * 1.3;
  const rests = down + ROLLS;
  const rest = beyond(MISSES.rests, 0.14);
  const past = flight(passes, down, beyond(0, MISSES.height), beyond(MISSES.lands, 0.04));
  draft.fly(
    thrown(release, passes, thrower.hand("throwing", release), beyond(0, MISSES.height)),
    past,
    ...bounces(past, rests, rest),
  );
  // The hitter comes through right where he sets off, so whoever gets there second waits.
  const crosses = passes + 0.45 + CROSSES;
  const hitter = contactAt + TO_FIRST;
  const goes = passes + 0.45 + (Math.abs(crosses - hitter) < NEAR ? hitter + NEAR - crosses : 0);
  const t = Math.max(rests, goes + distance(spot, [rest[0], rest[2]]) / 6 + 0.9);
  if (t > rests) draft.dead(rests, rest);
  pursue(draft, to, { t0: goes, t, at: rest, motion: "field_ground" });
  draft.hold(t, to, "glove");
  catcher.face(t + 0.7, yawToward([rest[0], rest[2]], [0, -14]));
  return t;
};
