import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { batSweetSpot, jointsOf } from "@blipit/scene3d/motion";
import { sampleActor, sampleBall, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack, BallSegment } from "@blipit/scene3d/timeline/types";
import { narrate } from "@feat/broadcast/booth/testing/transcript";
import { resultText } from "@feat/broadcast/components/graphics/playText";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PitchEvent, PlayEvent, RecordedPitch } from "@feat/gameplay/context/playEvents";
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

const isHit = (event: PlayEvent) => event.kind === "pitch" && event.recorded?.call === "hitBatter";

/** A foul that comes down where a fielder can run after it. */
const isPop = ({ recorded, script, release }: Shown): boolean =>
  recorded.call === "foul" &&
  recorded.track !== null &&
  recorded.path!.lands > 90 &&
  sampleBall(script, script.revealAt)![1] < 0.6 &&
  script.revealAt > release;

const games: PlayEvent[][] = [];
const hitBatters = () => games.flat().filter(isHit).length;
const shown: Shown[] = [];
beforeAll(async () => {
  // Two games at least, and more until batters have been hit and a foul stayed up: both are rare.
  for (let seed = 3; games.length < 2 || hitBatters() < 2 || !shown.some(isPop); seed++) {
    const events = await playNewEngineGame(seed);
    if (games.length >= 1 && hitBatters() < 2 && !events.some(isHit)) continue;
    games.push(events);
    let stage: Stage | null = null;
    for (const event of events) {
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
    if (late !== 0 && Math.sign(after) !== Math.sign(late))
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

const LIMBS = [
  ["thigh_l", "calf_l"],
  ["thigh_r", "calf_r"],
  ["calf_l", "foot_l"],
  ["calf_r", "foot_r"],
  ["upperarm_l", "lowerarm_l"],
  ["upperarm_r", "lowerarm_r"],
  ["lowerarm_l", "hand_l"],
  ["lowerarm_r", "hand_r"],
  ["pelvis", "neck_01"],
] as const;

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
    const [before, ball] = [turns - 1e-4, turns].map((t) => sampleBall(script, t)!);
    const joints = jointsOf(pose);
    // From the ball to the middle of the nearest arm, leg or side.
    const off = Math.min(
      ...LIMBS.flatMap(([a, b]) =>
        [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((k) =>
          distance(
            ball,
            toWorld(
              root,
              scale,
              joints[a].map((v, i) => v + (joints[b][i] - v) * k) as unknown as Vec3,
            ),
          ),
        ),
      ),
    );
    expect(off, label(script, "body", turns)).toBeLessThan(0.21);
    expect(distance(before, ball), label(script, "jump", turns)).toBeLessThan(0.02);
    expect(Math.abs(turns - release - recorded.flight.arrives)).toBeLessThan(0.025);
  }
});

it("a hit batter turns away, folds up over it, and the ball drops at their feet", () => {
  for (const { script, batter, release } of shown.filter((s) => s.recorded.call === "hitBatter")) {
    const blow = script.ball.filter((s) => s.kind === "flight" && s.t0 > release)[0].t0;
    const trunk = (t: number) => {
      const { pose, root, scale } = sampleActor(batter, t);
      const joints = jointsOf(pose);
      const [left, right, hips, neck] = (
        ["upperarm_l", "upperarm_r", "pelvis", "neck_01"] as const
      ).map((bone) => toWorld(root, scale, joints[bone]));
      return {
        // How far the chest faces the mound, from -1, the back to it, to 1.
        faces: (right[0] - left[0]) / Math.hypot(left[0] - right[0], left[2] - right[2]),
        bent: Math.hypot(neck[0] - hips[0], neck[2] - hips[2]) / (neck[1] - hips[1]),
        hips,
      };
    };
    expect(trunk(blow).faces, label(script, "faces the pitcher", blow)).toBeLessThan(-0.35);
    expect(trunk(blow + 0.7).bent, label(script, "stands up", blow)).toBeGreaterThan(0.6);
    expect(trunk(blow + 2.4).bent, label(script, "still bent", blow)).toBeLessThan(0.3);
    const rest = sampleBall(script, blow + 2)!;
    expect(rest[1]).toBeLessThan(0.06);
    const [x, , z] = trunk(blow).hips;
    expect(Math.hypot(rest[0] - x, rest[2] - z), label(script, "ball far", blow)).toBeLessThan(2.6);
  }
});

/** Beyond the lines from home plate. */
const isFoul = ([x, , z]: Vec3) => Math.abs(x) > -z;

it("tells a foul only once it is down, and never lets one end in fair ground", () => {
  const fouls = shown.filter(({ recorded }) => recorded.call === "foul");
  expect(fouls.length).toBeGreaterThan(50);
  for (const { script, release } of fouls) {
    const dead = script.ball.find((s) => s.kind === "dead" && s.t0 > release);
    const at = sampleBall(script, script.revealAt + 1e-3)!;
    const stopped = dead !== undefined && dead.t0 <= script.revealAt + 1e-3;
    // Down once already, though it may be on the hop again.
    const landed = script.ball.some(
      (s) =>
        s.kind === "flight" && s.t0 > release && s.t1 <= script.revealAt + 1e-3 && s.to[1] < 0.15,
    );
    expect(stopped || landed, label(script, "told", script.revealAt)).toBe(true);
    expect(isFoul(at), label(script, "fair", script.revealAt)).toBe(true);
  }
});

it("sends fielders after a foul that stays up over the field", () => {
  const pops = shown.filter(isPop);
  expect(pops.length).toBeGreaterThan(0);
  for (const { script } of pops) {
    const ran = script.actors.filter(({ path, team }) => {
      const until = path.filter(({ t }) => t <= script.revealAt);
      return team !== script.event.battingTeam && until.length > 4;
    });
    expect(ran.length, label(script, "nobody ran", script.revealAt)).toBeGreaterThan(0);
  }
});

it("the announcers say that he was hit, and never that he walked", () => {
  let told = 0;
  for (const events of games) {
    for (const style of ["television", "radio"] as const) {
      const beats = narrate(events, events[0].before, { style });
      for (const { event, beat, lines } of beats) {
        if (!isHit(event) || (beat !== "result" && beat !== "aftermath")) continue;
        const words = lines.map(({ text }) => text).join(" ");
        expect(words).not.toMatch(/ball four|walk|good eye|patient/i);
        if (beat !== "result") continue;
        expect(words).toMatch(/\bhit\b|hits|got|plunks|catches/i);
        told++;
      }
    }
  }
  expect(told).toBeGreaterThan(1);
}, 120_000);
