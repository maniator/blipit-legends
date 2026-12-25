import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import { isBelow, wayOut } from "../dugoutWay";
import { routeLength } from "../route";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import { lineSpot, slap } from "./greeting";
import { callOut, DOORS, quirks, sideOf } from "./teammates";

/** How fast a man walks in after a home run, m/s. */
export const STROLL = 1.55;
/** And how fast he leaves the field: an easy jog. */
const OFF_THE_FIELD = 2.7;
/** Metres between people waiting for him, who stand on both sides in turn. */
const SPACING = 0.95;
/** How many get up: a few for one more run, everybody who can for one that matters. */
const LINE_SIZE = { calm: 6, big: 7, slam: 8 } as const;
/** Seconds before he comes in that the first of them gets up. */
const GETS_UP = 6;

/** A point in the dugout: metres along it from the middle, on the free floor behind the rail. */
const inAisle = (side: 1 | -1, along: number): GroundPoint => [
  side * (23.07 + along * Math.SQRT1_2),
  2.07 - along * Math.SQRT1_2,
];
/** Where the line begins, by the gap in the rail nearest the plate, and where people end up. */
const FIRST = -5.2;
const FAR_END = 6.4;

/** From the field through the gap in the rail and down the dugout. */
export const wayIn = (side: 1 | -1, last = FAR_END): GroundPoint[] => {
  const { inside, outside } = DOORS[0];
  return [
    [side * outside[0], outside[1]],
    [side * inside[0], inside[1]],
    inAisle(side, FIRST),
    inAisle(side, last),
  ];
};

interface Walker {
  actor: ActorDraft;
  /** When he gets to the first of them. */
  enters: number;
  /** When he is through and stays where he is. */
  until: number;
}

const metresOf = (from: GroundPoint, way: readonly GroundPoint[]): number =>
  way.reduce((sum, to, i) => sum + distance(i ? way[i - 1] : from, to), 0);

/** Off the field at a good pace and then down the dugout at a stroll. */
export const walkIn = (actor: ActorDraft, t0: number, side: 1 | -1, last = FAR_END): Walker => {
  const way = wayIn(side, last);
  const enters = t0 + metresOf(actor.where(t0).at, way.slice(0, -1)) / OFF_THE_FIELD + 0.3;
  const until = enters + distance(way[way.length - 2], way[way.length - 1]) / STROLL + 0.3;
  actor.go({
    t0,
    t1: enters,
    via: way.slice(0, -1),
    from: actor.speedAt(t0 - 0.02),
    carry: true,
    onward: way[way.length - 1],
  });
  actor.go({ t0: enters, t1: until, via: way.slice(-1), from: actor.speedAt(enters - 0.02) });
  return { actor, enters, until };
};

/** Somebody he drove in walks in as number `place` after him, to be at the first at `at` or later. */
export const followIn = (
  actor: ActorDraft,
  { side, from, at, place }: { side: 1 | -1; from: number; at: number; place: number },
): Walker => {
  // Everybody stops a little short of the man in front.
  const last = FAR_END - 0.95 * place;
  const way = metresOf(actor.where(from).at, wayIn(side, last).slice(0, -1));
  const t0 = Math.max(from, actor.idleFrom + 0.3, at - way / OFF_THE_FIELD - 0.3);
  return walkIn(actor, t0, side, last);
};

/**
 * High fives all the way down the dugout. Nobody comes out on the field for them. Returns when the
 * last one is done.
 */
export const dugoutFives = (
  draft: ScriptDraft,
  event: PitchEvent,
  {
    walkers,
    stage,
    size,
  }: { walkers: readonly Walker[]; stage: Stage | null; size: keyof typeof LINE_SIZE },
): number => {
  const team = event.battingTeam;
  const side = sideOf(team);
  const vary = quirks(event, "home-run");
  const way = [inAisle(side, FIRST), inAisle(side, FAR_END)] as const;
  const heading = yawToward(way[0], way[1]);
  const mates = callOut(draft, event, { team, stage, count: LINE_SIZE[size] });
  let done = walkers[0].enters;
  mates.forEach((mate, n) => {
    const spot = lineSpot(way, n, SPACING);
    const from = mate.where(0).at;
    // Whoever comes from the clubhouse walks down the middle, past those who are there already.
    const below = isBelow(from, team);
    const via = below
      ? [wayOut(team, mate.track.role)[1], way[0], inAisle(side, FIRST + n * SPACING), spot.at]
      : [spot.at];
    const seconds = routeLength([from, ...via]) / STROLL + 0.5;
    const early = Math.max(GETS_UP, below ? seconds + 1.4 : 0);
    const t0 = Math.max(draft.revealAt + 1, walkers[0].enters - early + vary.range(0, 1.2));
    const arrives = t0 + seconds;
    mate.track.visible = [t0, mate.track.visible[1]];
    mate.go({ t0, t1: arrives, via, yaw: spot.yaw });
    mate.loop(vary.chance(0.75) ? "clap" : "celebrate", arrives + 0.3);
    let last = arrives;
    for (const walker of walkers) {
      const from = Math.max(walker.enters - 1, last + 0.2);
      last = slap(walker.actor, mate, spot.side, {
        heading,
        from,
        until: walker.until,
        then: "clap",
      });
    }
    done = Math.max(done, last);
  });
  // There they stay, and look out at the field again.
  walkers.forEach(({ actor, until }) => {
    const { at } = actor.where(until);
    actor.go({ t0: until, t1: until + 0.7, via: [at], yaw: side * -0.75 * Math.PI });
  });
  return done;
};
