import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { batSweetSpot, getMotionInfo, jointsOf } from "@blipit/scene3d/motion";
import { sampleActor, sampleBall, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack, BallSegment } from "@blipit/scene3d/timeline/types";
import { narrate } from "@feat/broadcast/booth/testing/transcript";
import { resultText } from "@feat/broadcast/components/graphics/playText";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlunkReaction } from "@feat/broadcast/timeline/plunkReaction";
import { isPlunkReaction } from "@feat/broadcast/timeline/plunkReaction";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PitchEvent, PlayEvent, RecordedPitch } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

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
      // From near the rubber: a third baseman throws from as deep when the ball goes round the horn.
      const pitch = script.ball.find(
        (s): s is Flight =>
          s.kind === "flight" && s.from[2] < -15 && s.from[2] > -18 && Math.abs(s.from[0]) < 3,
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

describe("hit by a pitch", () => {
  /*
   * Naftali: "Everything looks good aside for hit by pitch", and then: "Hit by pitch should have
   * more reactions?" Every tenth pitch of a game is thrown at the hitter instead, from the belly
   * button to the shin and from both sides, as few games have more than one of these.
   */
  interface Plunked {
    event: PitchEvent;
    script: PlayScript;
    batter: ActorTrack;
    /** When the ball gets them. */
    blow: number;
    motion: PlunkReaction;
  }
  const plunked: Plunked[] = [];
  const HEIGHTS = [1.1, 0.6, 0.1, -0.4, -1, -1.5];

  beforeAll(async () => {
    let n = 0;
    for (const event of await playNewEngineGame(3)) {
      if (event.kind !== "pitch" || !event.recorded || event.seq % 10) continue;
      const plain = buildPlayScript(event, { stage: null, pacing: "realistic" });
      const spot = plain.actors.find(({ role }) => role === "batter")!.path[0].at;
      const side = Math.sign(spot[0]);
      const location = { x: side * 2.25, y: HEIGHTS[n++ % HEIGHTS.length] };
      const hit: PitchEvent = {
        ...event,
        outcome: "ball",
        result: "walk",
        runs: 0,
        moves: [{ from: "batter", to: 0 } as PitchEvent["moves"][number]],
        location,
        recorded: { ...event.recorded, call: "hitBatter", launch: null, path: null },
      };
      const script = buildPlayScript(hit, { stage: null, pacing: "realistic" });
      const batter = script.actors.find(({ role }) => role === "batter")!;
      const taken = batter.segments.find(({ motion }) => isPlunkReaction(motion))!;
      const lead = getMotionInfo(taken.motion, taken.params).markers.contact!;
      const near = taken.t0 - taken.offset + lead;
      const blow = script.ball.find((s) => s.t0 > near - 0.03 && s.t0 < near + 0.03)!.t0;
      plunked.push({ event: hit, script, batter, blow, motion: taken.motion as PlunkReaction });
    }
  }, 300_000);

  const trunk = ({ batter }: Plunked, t: number) => {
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

  it("shows many ways to take it, and no hurt arm for a ball off the leg", () => {
    expect(new Set(plunked.map(({ motion }) => motion)).size).toBeGreaterThan(5);
    for (const { script, blow, motion } of plunked) {
      const [, height] = sampleBall(script, blow)!;
      if (/_(arm|high|fired)$/.test(motion))
        expect(height, label(script, motion, blow)).toBeGreaterThan(0.6);
      if (/_(hop|knee|low)$/.test(motion))
        expect(height, label(script, motion, blow)).toBeLessThan(1.1);
    }
  });

  it("turns them away from every one, and has them on their feet before they go", () => {
    for (const one of plunked) {
      const { script, batter, blow, motion } = one;
      expect(trunk(one, blow).faces, label(script, "faces the pitcher", blow)).toBeLessThan(-0.35);
      const { t1 } = batter.segments.find((s) => s.motion === motion)!;
      expect(trunk(one, t1).bent, label(script, "still bent", t1)).toBeLessThan(0.3);
      if (/_(high|low|knee|hop)$/.test(motion))
        expect(trunk(one, blow + 0.7).bent, label(script, "stands up", blow)).toBeGreaterThan(0.45);
    }
  });

  it("keeps the camera on whoever is down, and sends nobody down at high speed", () => {
    const down = plunked.filter(({ motion }) => /_(fall|knee)$/.test(motion));
    expect(down.length).toBeGreaterThan(0);
    for (const { event, script, batter, blow, motion } of down) {
      const { t1 } = batter.segments.find((s) => s.motion === motion)!;
      const away = script.shots.filter(
        (shot) => shot.t > blow && shot.t < t1 && shot.subject !== "batter",
      );
      expect(away, label(script, motion, blow)).toEqual([]);

      const quick = buildPlayScript(event, { stage: null, pacing: "fast" });
      const hitter = quick.actors.find(({ role }) => role === "batter")!;
      const taken = hitter.segments.find((s) => isPlunkReaction(s.motion))!;
      expect(taken.motion).not.toMatch(/_(fall|knee)$/);
    }
  });

  it("moves them no faster than a person, and no farther than out of the box", () => {
    for (const one of plunked) {
      const { script, batter, blow, motion } = one;
      const { t1 } = batter.segments.find((s) => s.motion === motion)!;
      const from = trunk(one, blow).hips;
      for (let t = blow; t < t1 + 0.3; t += 0.02) {
        const step = distance(trunk(one, t).hips, trunk(one, t + 0.02).hips);
        expect(step / 0.02, label(script, `${motion} jumps`, t)).toBeLessThan(4);
      }
      const [x, , z] = trunk(one, t1).hips;
      const away = Math.hypot(x - from[0], z - from[2]);
      expect(away, label(script, `${motion} goes too far`, t1)).toBeLessThan(1.15);
    }
  });

  it("sends the ball off them, and never through a leg", () => {
    const LEGS = [
      ["thigh_l", "calf_l", 0.07],
      ["thigh_r", "calf_r", 0.07],
      ["calf_l", "foot_l", 0.045],
      ["calf_r", "foot_r", 0.045],
    ] as const;
    for (const { script, batter, blow, motion } of plunked)
      for (let t = blow + 0.01; t < blow + 0.5; t += 0.01) {
        const { pose, root, scale } = sampleActor(batter, t);
        const joints = jointsOf(pose);
        const ball = sampleBall(script, t)!;
        for (const [a, b, thick] of LEGS) {
          const [from, to] = [a, b].map((bone) => toWorld(root, scale, joints[bone]));
          const gap = Math.min(
            ...Array.from({ length: 21 }, (_, i) =>
              distance(ball, from.map((v, n) => v + ((to[n] - v) * i) / 20) as unknown as Vec3),
            ),
          );
          expect(gap, label(script, `${motion}: ball in ${a}`, t)).toBeGreaterThan(thick);
        }
      }
  });

  it("leaves the ball on the ground close by, and out of their way to first", () => {
    for (const one of plunked) {
      const { script, batter, blow } = one;
      const rest = sampleBall(script, blow + 2.6)!;
      expect(rest[1]).toBeLessThan(0.06);
      expect(distance(rest, [trunk(one, blow).hips[0], 0, trunk(one, blow).hips[2]])).toBeLessThan(
        6,
      );
      for (let t = blow + 2.6; t < script.duration; t += 0.05) {
        const [x, z] = sampleRoot(batter, t).at;
        const off = Math.hypot(rest[0] - x, rest[2] - z);
        expect(off, label(script, "steps on the ball", t)).toBeGreaterThan(0.25);
      }
    }
  });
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
