import { narrate } from "@feat/broadcast/booth/testing/transcript";
import { resultText } from "@feat/broadcast/components/graphics/playText";
import type { Vec3 } from "@feat/broadcast/field/geometry";
import { batSweetSpot } from "@feat/broadcast/motion";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import { sampleActor, sampleBall, toWorld } from "@feat/broadcast/timeline/sampling";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { ActorTrack, BallSegment, PlayScript } from "@feat/broadcast/timeline/types";
import type { PitchEvent, RecordedPitch } from "@feat/gameplay/context/playEvents";
import { beforeAll, expect, it } from "vitest";

import { playNewEngineGame } from "@test/helpers/newEngineBroadcast";

import { distance, label } from "./games.testHelper";

/*
 * Asked: "Should try to show as accurate as possible in the rendered game." What a game on the new
 * engine recorded about each pitch is held against what the picture shows.
 */

interface Shown {
  script: PlayScript;
  event: PitchEvent;
  recorded: RecordedPitch;
  batter: ActorTrack;
  /** When the ball left the pitcher's hand. */
  release: number;
}

type Flight = Extract<BallSegment, { kind: "flight" }>;

const shown: Shown[] = [];
beforeAll(async () => {
  for (const seed of [3, 4]) {
    let stage: Stage | null = null;
    for (const event of await playNewEngineGame(seed)) {
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      stage = stageAfter(script);
      if (event.kind !== "pitch" || !event.recorded) continue;
      const pitch = script.ball.find(
        (s): s is Flight => s.kind === "flight" && s.from[2] < -15 && s.from[2] > -18,
      )!;
      const batter = script.actors.find(({ role }) => role === "batter")!;
      shown.push({ script, event, recorded: event.recorded, batter, release: pitch.t0 });
    }
  }
}, 300_000);

const swings = () => shown.filter(({ recorded }) => recorded.swing.swing === true);
const lateOf = ({ flight, swing }: RecordedPitch) =>
  swing.swing === true ? swing.at - flight.arrives : 0;

/** Metres from the middle of the ball to the middle of the nearest part of the bat. */
const gapAt = ({ script, batter }: Shown, t: number): number => {
  const { pose, root, scale } = sampleActor(batter, t);
  const bats = batter.segments.find(({ motion }) => motion === "bat_swing")!.params.side ?? "R";
  const middle = batSweetSpot(pose, bats)!;
  const along = (metres: number): Vec3 =>
    toWorld(root, scale, middle.map((v, i) => v + pose.batDir![i] * metres) as unknown as Vec3);
  const ball = sampleBall(script, t)!;
  // From the handle to the end of the barrel.
  return Math.min(
    ...Array.from({ length: 24 }, (_, i) => distance(ball, along(-0.45 + (i * 0.6) / 23))),
  );
};

/** The closest the bat comes to the ball on its way in. */
const closest = (one: Shown, until: number): number => {
  let best = Infinity;
  for (let t = until - 0.1; t <= until + 1e-6; t += 0.002) best = Math.min(best, gapAt(one, t));
  return best;
};

const metAt = ({ script, release }: Shown): number =>
  script.cues.find(
    (cue) => cue.kind === "sound" && cue.t > release && cue.sound.startsWith("bat_"),
  )!.t;

/** Half a bat and half a ball. */
const TOUCHING = 0.068;

it("brings the bat to the ball on every hit and foul, early or late", () => {
  const problems: string[] = [];
  const hits = swings().filter(({ recorded }) => ["foul", "inPlay"].includes(recorded.call));
  for (const one of hits) {
    const met = metAt(one);
    const gap = gapAt(one, met - 1e-4);
    const late = Math.round(lateOf(one.recorded) * 1000);
    if (Math.abs(gap - TOUCHING) > 0.03)
      problems.push(`${label(one.script, `${late} ms`, met)}: ${gap.toFixed(3)} m`);
    // Early is out in front, late is deeper: never the other way round.
    const after = met - one.release - one.recorded.flight.arrives;
    if (Math.sign(after) !== Math.sign(lateOf(one.recorded)))
      problems.push(`${label(one.script, `${late} ms`, met)}: met ${after.toFixed(3)} s after`);
  }
  expect(hits.length).toBeGreaterThan(100);
  expect(problems.slice(0, 12)).toEqual([]);
});

it("shows daylight between bat and ball on every miss", () => {
  const problems: string[] = [];
  const misses = swings().filter(({ recorded }) => recorded.call === "swingingStrike");
  for (const one of misses) {
    const gap = closest(one, one.release + one.recorded.flight.arrives + 0.03);
    if (gap < TOUCHING)
      problems.push(`${label(one.script, "miss", one.release)}: ${gap.toFixed(3)} m`);
  }
  expect(misses.length).toBeGreaterThan(30);
  expect(problems.slice(0, 12)).toEqual([]);
});

it("takes a pitch as long to arrive as the engine says", () => {
  const off = shown.filter(({ script, recorded, release }) => {
    // Nothing slows a pitch, so the way so far tells when it gets to the plate.
    const [from, to] = [0, 0.3].map((s) => sampleBall(script, release + s)!);
    const seconds = (0.3 * (-0.5 - from[2])) / (to[2] - from[2]);
    return Math.abs(seconds - recorded.flight.arrives) > 0.002;
  });
  expect(off.map(({ script }) => label(script, "pitch", 0))).toEqual([]);
});

it("nobody swings at a pitch they took, and nobody takes one they swung at", () => {
  for (const { script, recorded, batter } of shown) {
    const moved = batter.segments.map(({ motion }) => motion);
    const want = { true: "bat_swing", bunt: "bat_bunt", false: null }[`${recorded.swing.swing}`];
    const seen = moved.find((motion) => motion === "bat_swing" || motion === "bat_bunt") ?? null;
    expect(seen, label(script, recorded.call, 0)).toBe(want);
  }
});

it("a hit batter is hit: the ball stops at the body and never gets to the catcher", async () => {
  const hit = shown.filter(({ recorded }) => recorded.call === "hitBatter");
  expect(hit.length).toBeGreaterThan(0);
  for (const { event, script, batter, release, recorded } of hit) {
    expect(resultText(event)).toBe("Hit by pitch");
    expect(
      script.ball.some((s) => s.kind === "held" && s.by === "C" && s.t0 > release),
      label(script, "caught", release),
    ).toBe(false);
    const turns = script.ball.filter((s) => s.kind === "flight" && s.t0 > release)[0].t0;
    const { pose, root, scale } = sampleActor(batter, turns);
    const [x, , z] = toWorld(root, scale, pose.pelvis);
    const [before, ball] = [turns - 1e-4, turns].map((t) => sampleBall(script, t)!);
    // An arm, a hand or a hip, all within reach of the middle of the body.
    expect(Math.hypot(ball[0] - x, ball[2] - z), label(script, "body", turns)).toBeLessThan(0.6);
    expect(distance(before, ball), label(script, "jump", turns)).toBeLessThan(0.02);
    expect(Math.abs(turns - release - recorded.flight.arrives)).toBeLessThan(0.012);
  }
});

it("tells a foul only once it is down, and sends it to the side the bat did", () => {
  const fouls = shown.filter(({ recorded }) => recorded.call === "foul");
  expect(fouls.length).toBeGreaterThan(50);
  for (const one of fouls) {
    const { script, recorded, release } = one;
    const down = script.ball.find(
      (s): s is Flight => s.kind === "flight" && s.t0 >= metAt(one) - 1e-6,
    )!;
    expect(script.revealAt, label(script, "told", release)).toBeGreaterThanOrEqual(down.t1 - 1e-6);
    if (recorded.launch)
      expect(Math.sign(down.to[0]), label(script, "side", release)).toBe(
        Math.sign(recorded.launch.spray),
      );
  }
});

it("the announcers say that he was hit, and never that he walked", async () => {
  let told = 0;
  for (const style of ["television", "radio"] as const)
    for (const seed of [3, 4]) {
      const events = await playNewEngineGame(seed);
      const beats = narrate(events, events[0].before, { style });
      for (const { event, beat, lines } of beats) {
        const hit = event.kind === "pitch" && event.recorded?.call === "hitBatter";
        if (!hit || (beat !== "result" && beat !== "aftermath")) continue;
        const words = lines.map(({ text }) => text).join(" ");
        expect(words).not.toMatch(/ball four|walk|good eye|patient/i);
        if (beat !== "result") continue;
        expect(words).toMatch(/\bhit\b|hits|got|plunks|catches/i);
        told++;
      }
    }
  expect(told).toBeGreaterThan(1);
});
