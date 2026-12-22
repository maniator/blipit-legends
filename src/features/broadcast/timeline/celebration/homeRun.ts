import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, yawToward } from "@feat/broadcast/field/geometry";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import type { Pacing } from "../types";
import { crossPlate, walkOn } from "./crossPlate";
import { lineSpot, slap } from "./greeting";
import { mob, turnRound } from "./mob";
import { clearPlate, waitingSpot } from "./pile";
import { callOut, goIn, quirks, runOut, sideOf } from "./teammates";

/** When everyone who scores touches the plate. */
export interface Trot {
  /** Runners who were on base, in the order they come home. */
  runners: readonly { actor: ActorDraft; home: number }[];
  /** When the hitter touches the plate. */
  home: number;
  stage: Stage | null;
  pacing: Exclude<Pacing, "instant">;
}

const STROLL = 1.55;
const SPACING = 1.05;
/** Seconds after the ball is gone that the first teammate is on the top step. */
const NEWS = 1.2;
/** How many come out: a few for one more run, everybody who can for one that matters. */
const LINE_SIZE = { calm: 5, big: 7, slam: 8 } as const;
/** From this significance on a home run is a big one. */
const BIG = 0.85;
/** Seconds between people coming down the line. */
const BEHIND = 1.7;
/** Seconds a slam's four scorers jump about together. */
const SLAM_PARTY = 5.4;

/**
 * Where a slam's party is: straight on from the plate for a man who comes from third, so he runs
 * into their arms. Nobody has to turn round.
 */
const PARTY: GroundPoint = [1.9, 1.5];

/** Along the way from the plate to the dugout, on the dirt and grass in front of it. */
const dugoutLine = (side: 1 | -1): readonly [GroundPoint, GroundPoint] => [
  [side * 9.7, 1.5],
  [side * 16.7, 5.5],
];
const plateLine = (side: 1 | -1): readonly [GroundPoint, GroundPoint] =>
  side === 1
    ? [
        [2.1, 0.6],
        [7.2, 0.9],
      ]
    : [
        [-1.9, 1.7],
        [-7, 1.5],
      ];

/** The hitter who is up next leaves the on-deck circle to be first in line. */
const comeOver = (actor: ActorDraft, t: number, to: { at: GroundPoint; yaw: number }): void => {
  const metres = distance(actor.where(t).at, to.at);
  actor.go({ t0: t, t1: t + metres / 1.7 + 0.4, via: [to.at], yaw: to.yaw });
};

/**
 * What waits for a home run hitter: the men he drove in and the next hitter at the plate, then
 * teammates lined up in front of the dugout. Four runs get a party at the plate first. Returns
 * when he is through the line.
 */
export const welcomeHome = (draft: ScriptDraft, event: PitchEvent, trot: Trot): number => {
  const { runners, stage, pacing } = trot;
  const team = event.battingTeam;
  const side = sideOf(team);
  const vary = quirks(event, "home-run");
  const hero = draft.get("batter");
  const deck = draft.actors.get("on_deck");
  const slam = runners.length === 3;

  const greeters = [...(deck ? [deck] : []), ...runners.map(({ actor }) => actor)];
  const line = plateLine(side);
  const posts = greeters.map((_, n) => {
    if (!slam) return lineSpot(line, n, SPACING);
    const at = waitingSpot(n, greeters.length, PARTY);
    return { at, yaw: yawToward(at, [-3, -3]), side: "left" as const };
  });
  if (deck) {
    // He leaves his bat in the circle: he needs the hand.
    deck.track.equipment.batUntil = draft.revealAt + 2.4;
    comeOver(deck, draft.revealAt + 2.5, posts[0]);
  }
  runners.forEach(({ actor, home: scored }, i) =>
    walkOn(
      actor,
      crossPlate(actor, scored, slam ? { side, to: [PARTY] } : { side }).past,
      posts[i + greeters.length - runners.length],
    ),
  );
  if (slam) clearPlate(draft, side);
  const crossing = crossPlate(hero, trot.home, slam ? { side, to: [PARTY] } : { side });
  const home = crossing.touch;
  draft.plateAt = home;

  draft.cue({
    t: home,
    kind: "crowd",
    reaction: slam ? "roar" : "applause",
    intensity: slam ? 1 : 0.7,
    favors: team,
  });
  const shot = (t: number, focus: GroundPoint, subject: "batter" | null = "batter") =>
    draft.shot({ t, kind: "gathering", subject, focus });
  shot(home - 1.1, slam ? PARTY : [side * 1.5, 0]);

  let leaves = crossing.past;
  if (slam) {
    // They close in as he comes; the picture stays until they have jumped themselves out.
    const until = home + 0.3 + SLAM_PARTY;
    leaves = mob([hero], greeters, { middle: PARTY, from: home, until }) + 0.2;
    turnRound(hero, { from: hero.arrival + 0.8, until, to: dugoutLine(side)[0] });
    draft.shot({ t: leaves + 0.6, kind: "crowd", subject: null });
  }

  // The line in front of the dugout is for a broadcast that has the time.
  const extended = pacing === "realistic";
  const way = dugoutLine(side);
  const heading = yawToward(line[0], line[1]);
  const [start, end] = way;
  const plateEnd: GroundPoint = slam ? hero.where(leaves).at : line[1];
  const route = slam ? [start, end] : [plateEnd, start, end];
  const metres = [hero.where(leaves).at, ...route].reduce(
    (sum, at, i, all) => sum + (i ? distance(all[i - 1], at) : 0),
    0,
  );
  const through = leaves + metres / STROLL + 0.5;
  hero.go({ t0: leaves, t1: through, via: route, carry: true, from: hero.speedAt(leaves - 0.02) });

  let done = leaves;
  if (!slam)
    greeters.forEach((greeter, n) => {
      const passing = { heading, from: leaves, until: through, then: "stand" as const };
      done = slap(hero, greeter, posts[n].side, passing);
    });
  if (!extended) {
    goIn(hero, Math.min(through, done + 1));
    runners.forEach(({ actor }, i) =>
      goIn(actor, Math.max(leaves + 1.6 + i, actor.idleFrom + 0.4)),
    );
    return done + 1;
  }

  // Everybody he drove in comes down the line behind him.
  const enters = through - distance(start, end) / STROLL;
  const walkers = [{ actor: hero, enters, until: through }];
  runners.forEach(({ actor }, i) => {
    const at = enters + (i + 1) * BEHIND;
    const wanted = at - distance(actor.where(leaves).at, start) / STROLL;
    const t0 = Math.max(leaves + 0.7, actor.idleFrom + 0.3, wanted);
    const until = Math.max(at, t0 + distance(actor.where(t0).at, start) / STROLL);
    const t1 = until + distance(start, end) / STROLL;
    actor.go({ t0, t1, via: [start, end], carry: true });
    walkers.push({ actor, enters: until - 1, until: t1 });
  });

  const size = slam ? "slam" : draft.significance >= BIG ? "big" : "calm";
  const mates = callOut(draft, event, { team, stage, count: LINE_SIZE[size] });
  const course = yawToward(start, end);
  mates.forEach((mate, n) => {
    const spot = lineSpot(way, n, SPACING * 0.9);
    const out = slam
      ? home + vary.range(0, 1)
      : Math.max(draft.revealAt + NEWS, home - 7 + (mates.length - n) * 0.4 + vary.range(0, 0.4));
    const arrives = runOut(mate, { t: out, to: spot.at, yaw: spot.yaw, pace: 3.4 });
    mate.loop(vary.chance(0.75) ? "clap" : "celebrate", arrives + 0.5);
    let last = arrives;
    for (const walker of walkers) {
      const from = Math.max(walker.enters - 1, last + 0.2);
      last = slap(walker.actor, mate, spot.side, {
        heading: course,
        from,
        until: walker.until,
        then: "clap",
      });
    }
    done = Math.max(done, last);
    goIn(mate, last + vary.range(1.4, 2.6), 1.4);
  });
  walkers.forEach(({ actor, until }) => goIn(actor, until, STROLL));

  // From the far side of the plate it is a longer walk: long enough to see him on it.
  if (slam && enters - 1.6 - leaves > 5)
    draft.shot({ t: leaves + 3.2, kind: "runner", subject: "batter" });
  const lane: GroundPoint = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
  draft.shot({ t: enters - 1.6, kind: "greeting", subject: null, focus: lane });
  if (slam) {
    draft.shot({ t: enters + 3, kind: "crowd", subject: null });
    draft.shot({ t: enters + 5.4, kind: "greeting", subject: null, focus: lane });
  }
  draft.cue({ t: enters + 2, kind: "crowd", reaction: "applause", intensity: 0.5, favors: team });
  // Then a look at the man who threw it.
  draft.shot({ t: done + 0.7, kind: "player_close", subject: "P" });
  return done + 0.5;
};
