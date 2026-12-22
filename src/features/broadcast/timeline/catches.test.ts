import { distance, fenceDistance } from "@feat/broadcast/field/geometry";
import { getMotionInfo } from "@feat/broadcast/motion";
import { solePoint } from "@feat/broadcast/motion/reach";
import type { MotionName } from "@feat/broadcast/motion/types";
import { bagSpot } from "@feat/broadcast/timeline/fielding";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { battedBallOf } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import { contactOf } from "./contact";
import { recordedSpot } from "./recordedPlay";
import { sampleActor, sampleRoot, toWorld } from "./sampling";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";
import type { ActorTrack, PlayScript } from "./types";

/** Naftali, 2026-12-22: "No jumping at the wall to try to catch or anything? Diving catches?
 * Catch runner tagging up?" */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const DIVES: ReadonlySet<MotionName> = new Set(["field_dive", "field_layout"]);
const LEAPS: ReadonlySet<MotionName> = new Set(["field_leap", "field_wall_leap"]);
/** Games enough to see every kind of catch, whichever games they are. */
const FIRST = 103;
const ENOUGH = { dive: 4, leap: 2, missed: 1, tagging: 2 };
const MOST_GAMES = 40;

interface Play {
  id: string;
  script: PlayScript;
  event: PitchEvent;
  ball: NonNullable<ReturnType<typeof battedBallOf>>;
}

const actorOf = ({ actors }: PlayScript, role: string): ActorTrack =>
  actors.find((actor) => actor.role === role)!;
const whoDid = ({ actors }: PlayScript, motions: ReadonlySet<MotionName>): string[] =>
  actors
    .filter(({ segments }) => segments.some(({ motion }) => motions.has(motion)))
    .map(({ role }) => role);
const heldFrom = ({ ball }: PlayScript, by: string): number =>
  ball.find((b) => b.kind === "held" && b.by === by && b.hand === "glove")!.t0;

describe("catches, dives and tag-ups over whole games", () => {
  const plays: Play[] = [];
  beforeAll(async () => {
    const seen = { dive: 0, leap: 0, missed: 0, tagging: 0 };
    const short = (): boolean =>
      (Object.keys(ENOUGH) as (keyof typeof ENOUGH)[]).some((kind) => seen[kind] < ENOUGH[kind]);
    for (let seed = FIRST; short() && seed < FIRST + MOST_GAMES; seed += 1) {
      let stage: Stage | null = null;
      for (const event of playGame(seed).events) {
        await takeTurn();
        const script = buildPlayScript(event, { stage, pacing: "realistic" });
        stage = stageAfter(script);
        const ball = event.kind === "pitch" ? battedBallOf(event) : null;
        if (!ball || event.kind !== "pitch") continue;
        if (ball.effort === "dive" || ball.effort === "leap") seen[ball.effort] += 1;
        if (ball.missedDive) seen.missed += 1;
        if (whoDid(script, new Set<MotionName>(["runner_tag_break"])).length > 0) seen.tagging += 1;
        plays.push({ id: `${seed} #${event.seq}`, script, event, ball });
      }
    }
  });

  it("shows a dive or a leap when the game had one, and never otherwise", () => {
    let dives = 0;
    let leaps = 0;
    let missed = 0;
    let missedSeen = 0;
    for (const { id, script, ball } of plays) {
      const { effort, fielder, missedDive } = ball;
      const divers = whoDid(script, DIVES);
      if (effort === "dive") {
        expect(divers, id).toContain(fielder!.position);
        dives++;
      }
      for (const who of divers)
        expect([effort === "dive" && fielder?.position, missedDive?.position], id).toContain(who);
      // Not when the ball goes by within a step of them.
      if (missedDive) {
        missed++;
        if (divers.includes(missedDive.position)) missedSeen++;
      }
      const leapers = whoDid(script, LEAPS);
      expect(leapers, id).toEqual(effort === "leap" ? [fielder!.position] : []);
      leaps += leapers.length;
    }
    expect(dives).toBeGreaterThan(3);
    expect(leaps).toBeGreaterThan(1);
    expect(missedSeen).toBeGreaterThan(missed * 0.7);
  });

  it("catches the ball about where and when the game says, without anybody flying there", () => {
    for (const { id, script, ball, event } of plays) {
      // A fly that is dropped lands somewhere else.
      if (
        event.outs === 0 ||
        !ball.caught ||
        !ball.fielder?.position.endsWith("F") ||
        !ball.fieldedAt
      )
        continue;
      const who = ball.fielder.position;
      const t = heldFrom(script, who);
      const track = actorOf(script, who);
      const { at } = sampleRoot(track, t);
      expect(distance(at, recordedSpot(ball.fieldedAt)), id).toBeLessThan(4.5);
      let fastest = 0;
      for (let s = t - ball.hangTime; s < t; s += 0.1)
        fastest = Math.max(fastest, sampleRoot(track, s).speed);
      expect(fastest, id).toBeLessThan(10);
    }
  });

  it("has a fielder at the wall lean on it and never go through it", () => {
    const AT_WALL: ReadonlySet<MotionName> = new Set(["field_wall_catch", "field_wall_leap"]);
    let seen = 0;
    for (const { id, script } of plays) {
      for (const role of whoDid(script, AT_WALL)) {
        const track = actorOf(script, role);
        const { t0, t1 } = track.segments.find(({ motion }) => AT_WALL.has(motion))!;
        const catchAt = heldFrom(script, role);
        for (let t = t0; t < t1; t += 1 / 30) {
          const { pose, root, scale } = sampleActor(track, t);
          for (const point of [pose.pelvis, pose.handL, pose.handR]) {
            const [x, , z] = toWorld(root, scale, point);
            const room = fenceDistance(Math.atan2(x, -z)) - Math.hypot(x, z);
            expect(room, `${id} at ${(t - t0).toFixed(2)}`).toBeGreaterThan(0);
            if (point === pose.pelvis && Math.abs(t - catchAt) < 0.05)
              expect(room, id).toBeLessThan(0.4);
          }
        }
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(1);
  });

  it("keeps a runner's foot on the bag until the catch, and sends them off at once", () => {
    let seen = 0;
    for (const { id, script, event } of plays) {
      for (const role of whoDid(script, new Set<MotionName>(["runner_tag_break"]))) {
        const track = actorOf(script, role);
        const waits = track.segments.find(({ motion }) => motion === "runner_tag")!;
        const contactAt = contactOf(script);
        // Or down on the grass, for whoever was on third.
        const caught = script.ball.find((b) => b.kind === "flight" && b.t0 >= contactAt)!.t1;
        const base = (Number(role.at(-1)) - 1) as 0 | 1 | 2;
        const bag = bagSpot(base);
        const foot = (t: number): number => {
          const { pose, root, scale } = sampleActor(track, t);
          const [x, , z] = toWorld(root, scale, solePoint(pose, "l"));
          return distance([x, z], bag);
        };
        for (let t = waits.t0 + 0.3; t <= caught; t += 0.1) expect(foot(t), id).toBeLessThan(0.22);
        expect(distance(sampleRoot(track, caught + 2).at, bag), id).toBeGreaterThan(7);
        // Seen on the way, not only at the end.
        const cuts = script.shots.filter((s) => s.kind === "runner" && s.subject === role);
        const lead = event.moves.filter(({ from, to }) => typeof from === "number" && to !== from);
        if (lead.length === 1 && event.outs > 0)
          expect(cuts.at(-1)!.t - caught, id).toBeCloseTo(0.3);
        // And before it, waiting on the bag, when the ball is up long enough to look away.
        if (caught - waits.t0 > 4.7) expect(cuts.length, id).toBe(2);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(1);
  });

  it("keeps a runner on third on the bag under a high fly, however it ends", () => {
    let seen = 0;
    for (const { id, script, event, ball } of plays) {
      const { runner_3: onThird } = Object.fromEntries(script.actors.map((a) => [a.role, a]));
      const flight = script.ball.find(
        ({ kind, t0 }) => kind === "flight" && t0 >= contactOf(script),
      );
      const hang = flight ? flight.t1 - flight.t0 : 0;
      if (!onThird || event.before.outs === 2 || event.result === "homerun" || hang < 3.5) continue;
      if (!script.hit?.fielder?.endsWith("F") || !ball.fielder) continue;
      expect(sampleRoot(onThird, flight!.t1 - 0.3).speed, id).toBeLessThan(0.2);
      expect(distance(sampleRoot(onThird, flight!.t1 - 0.3).at, bagSpot(2)), id).toBeLessThan(1);
      seen++;
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("keeps every outfielder who catches a fly this side of the wall", () => {
    for (const { id, script, event, ball } of plays) {
      const who = script.hit?.fielder;
      if (!who?.endsWith("F") || !ball.caught || event.outs === 0) continue;
      const caught = heldFrom(script, who);
      for (let t = caught - 1; t < caught + 2; t += 0.1) {
        const [x, z] = sampleRoot(actorOf(script, who), t).at;
        const room = fenceDistance(Math.atan2(x, -z)) - Math.hypot(x, z);
        expect(room, `${id} at ${(t - caught).toFixed(1)}`).toBeGreaterThan(0.1);
      }
    }
  });

  // Naftali, 2026-12-22: "a hit to third basement, then he got it, stood there for a second and
  // then threw it to first and missed getting the out".
  it("never has a fielder stand there holding the ball before a throw", () => {
    const MOVES = /^(run|jog|walk|sprint|field_|catcher_|bat_|runner_)/;
    const WAITS = /^field_(ready|watch)$/;
    let throws = 0;
    for (const { id, script } of plays) {
      const who = script.hit?.fielder;
      const contactAt = contactOf(script);
      const held = script.ball.find((b) => b.kind === "held" && b.by === who && b.t0 > contactAt);
      const thrown = held && script.ball.find((b) => b.kind === "flight" && b.t0 > held.t0);
      // Back to the pitcher once it is over is another matter.
      if (!who || !thrown || thrown.t0 > script.revealAt) continue;
      let idle = 0;
      for (let t = held.t0; t < thrown.t0; t += 0.05) {
        const motion = actorOf(script, who).segments.find(
          ({ t0, t1 }) => t0 <= t && t1 > t,
        )?.motion;
        if (!motion || !MOVES.test(motion) || WAITS.test(motion)) idle += 0.05;
      }
      expect(idle, `${id} ${who}`).toBeLessThan(0.45);
      throws++;
    }
    expect(throws).toBeGreaterThan(20);
  });

  it("lets nobody throw while still in the air or on the grass", () => {
    for (const { id, script } of plays) {
      for (const { role, segments } of script.actors) {
        segments.forEach(({ motion, t0, offset }, i) => {
          if (!DIVES.has(motion) && motion !== "field_wall_leap") return;
          const next = segments[i + 1];
          const { duration } = getMotionInfo(motion);
          expect(next.t0 - (t0 - offset), `${id} ${role}`).toBeGreaterThan(duration * 0.8);
        });
      }
    }
  });
});
