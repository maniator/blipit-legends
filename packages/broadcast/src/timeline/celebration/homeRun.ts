import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import { crossPlate, walkOn } from "./crossPlate";
import { dugoutFives, followIn, STROLL, walkIn, wayIn } from "./dugoutFives";
import { lineSpot, slap } from "./greeting";
import { mob, turnRound } from "./mob";
import { clearPlate, waitingSpot } from "./pile";
import { goIn, sideOf } from "./teammates";

/** When everyone who scores touches the plate. */
export interface Trot {
  /**
   * Runners who were on base, in the order they come home. `past`: already over the plate by then,
   * at full speed.
   */
  runners: readonly { actor: ActorDraft; home: number; past?: number }[];
  /** When the hitter touches the plate. */
  home: number;
  stage: Stage | null;
  pacing: Exclude<Pacing, "instant">;
}

const SPACING = 1.05;
/** From this significance on a home run is a big one. */
const BIG = 0.85;
/** Seconds between people coming down the line. */
const BEHIND = 1.7;
/** Seconds a slam's four scorers jump about together. */
const SLAM_PARTY = 3.6;

/**
 * Where a slam's party is: straight on from the plate for a man who comes from third, so he runs
 * into their arms. Nobody has to turn round.
 */
const PARTY: GroundPoint = [1.9, 1.5];

/** Along the way from the plate to the dugout. */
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
 * teammates lined up in the dugout. Four runs get a party at the plate first. Returns
 * when he is through the line.
 */
export const welcomeHome = (draft: ScriptDraft, event: PitchEvent, trot: Trot): number => {
  const { runners, stage, pacing } = trot;
  const team = event.battingTeam;
  const side = sideOf(team);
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
  runners.forEach(({ actor, home: scored, past }, i) =>
    walkOn(
      actor,
      past ?? crossPlate(actor, scored, slam ? { side, to: [PARTY] } : { side }).past,
      posts[i + greeters.length - runners.length],
    ),
  );
  if (slam) clearPlate(draft, [-1.6, 5.4], [1.5, 4.5]);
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
    turnRound(hero, { from: hero.arrival + 0.8, until, to: wayIn(side)[0] });
    draft.shot({ t: leaves + 0.6, kind: "crowd", subject: null });
  }

  // What goes on in the dugout is for a broadcast that has the time.
  const extended = pacing === "realistic";
  const heading = yawToward(line[0], line[1]);
  // Slowly past those at the plate, then quicker over the grass, and slowly again inside.
  let off = leaves;
  if (!slam) {
    off = leaves + distance(hero.where(leaves).at, line[1]) / STROLL;
    hero.go({
      t0: leaves,
      t1: off,
      via: [line[1]],
      carry: true,
      from: hero.speedAt(leaves - 0.02),
    });
  }
  const { enters: arrives, until: through } = walkIn(hero, off, side);

  let done = leaves;
  if (!slam)
    greeters.forEach((greeter, n) => {
      const passing = { heading, from: leaves, until: off, then: "stand" as const };
      done = slap(hero, greeter, posts[n].side, passing);
    });
  const greeted = done;
  if (!extended) {
    goIn(hero, Math.min(through, done + 1));
    runners.forEach(({ actor }, i) =>
      goIn(actor, Math.max(leaves + 1.6 + i, actor.idleFrom + 0.4)),
    );
    return done + 1;
  }

  // Everybody he drove in comes in behind him.
  const size = slam ? "slam" : draft.significance >= BIG ? "big" : "calm";
  done = dugoutFives(draft, event, {
    stage,
    size,
    walkers: [
      { actor: hero, enters: arrives, until: through },
      ...runners.map(({ actor }, i) =>
        followIn(actor, {
          side,
          from: leaves + 0.7,
          at: arrives + (i + 1) * BEHIND,
          place: i + 1,
        }),
      ),
    ],
  });

  // Then him on his way in, if that takes long enough to see it.
  const walking = slam ? leaves + 3.2 : greeted + 0.8;
  if (arrives - 1.8 - walking > 1.8) draft.shot({ t: walking, kind: "runner", subject: "batter" });
  // From the field, over the rail: first on him, then on all of them.
  const inside: GroundPoint = [side * 22, 1.5];
  draft.shot({ t: arrives - 1.8, kind: "gathering", subject: "batter", focus: inside });
  if (done - arrives > 5.5) draft.shot({ t: arrives + 3, kind: "dugout", subject: null });
  draft.cue({ t: arrives + 1, kind: "crowd", reaction: "applause", intensity: 0.5, favors: team });
  // Then a look at the man who threw it.
  draft.shot({ t: done + 0.7, kind: "player_close", subject: "P" });
  return done + 0.5;
};
