import { frameShot } from "@blipit/scene3d/renderer/cameras/shots";
import { sampleActor, sampleBall } from "@blipit/scene3d/timeline/sampling";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { buildLoosening } from "./loosenUp";
import type { PlayScript } from "./playScript";
import { stageAfter } from "./stage";

/** The start of a game, as the player hands it over. */
const opening = (seed: number): PlayEvent => {
  const { seq, before, inning, battingTeam } = playGame(seed).events[0];
  const state = { ...before, gameInstanceId: `game-${seed}` };
  return { kind: "session", seq, before: state, after: state, inning, battingTeam };
};
const build = (seed: number, seconds = 23, fromStands = false): PlayScript =>
  buildLoosening(opening(seed), { seconds, fromStands });
/** The players on the grass: nobody on a bench or in a bullpen, and no umpires. */
const onTheGrass = ({ actors }: PlayScript) =>
  actors.filter(({ role }) => !/^(bench|pen|ump)_/.test(role));
/** What `role` does at some point between two moments. */
const doing = ({ actors }: PlayScript, role: string, [from, to]: readonly [number, number]) =>
  actors
    .find((actor) => actor.role === role)!
    .segments.filter(({ t0, t1 }) => t1 > from && t0 < to)
    .map(({ motion }) => motion);

describe("the teams loosening up before a game", () => {
  it("has both teams out there, each player once, throwing, stretching and running", () => {
    for (const seed of [42, 7, 3]) {
      const script = build(seed);
      const actors = onTheGrass(script);
      for (const team of [0, 1]) {
        const side = actors.filter((actor) => actor.team === team);
        expect(side.length).toBeGreaterThanOrEqual(7);
        const did = new Set(side.flatMap(({ segments }) => segments.map(({ motion }) => motion)));
        for (const motion of ["warmup_throw", "field_catch_chest", "idle_stretch", "run"] as const)
          expect([...did]).toContain(motion);
      }
      const ids = actors.map(({ team, playerId }) => `${team}:${playerId}`);
      expect(new Set(ids).size).toBe(ids.length);
      // One ball for each pair. The bullpens have their own.
      const held = script.spareBalls.map(([first]) => (first.kind === "held" ? first.by : null));
      expect(held.filter((by) => actors.some(({ role }) => role === by)).length).toBe(4);
    }
  });

  it("is the same every time for one game", () => {
    expect(build(42)).toEqual(build(42));
  });

  it("ends with the visitors on the way in and the home side still out there", () => {
    for (const seconds of [24, 11, 9]) {
      const script = build(42, seconds);
      const { players } = stageAfter(script);
      const home = players.filter(({ team, role }) => team === 1 && !/^(bench|pen)_/.test(role));
      expect(home.length).toBe(7);
      const visitors = script.actors.filter(({ role }) => role.startsWith("exit_"));
      expect(visitors.length).toBe(9);
      for (const { role, segments } of visitors)
        expect(
          segments.map(({ motion }) => motion),
          `${role} in ${seconds} s`,
        ).toContain("jog");
    }
  });

  it("only turns to a run, a catch or a stretch that is really there to see", () => {
    for (let seconds = 9; seconds <= 40; seconds += 1) {
      const script = build(seconds, seconds);
      script.shots.forEach(({ t, kind, subject }, i) => {
        const until = script.shots[i + 1]?.t ?? seconds;
        const what = `${kind} in ${seconds} s`;
        expect(until - t, what).toBeGreaterThan(2.5);
        if (kind === "outfield_track") expect(doing(script, subject!, [t, until])).toContain("run");
        if (kind === "player_close")
          expect(doing(script, subject!, [t + 0.5, t + 2]), what).toEqual(["idle_stretch"]);
        if (kind === "runner") {
          const actor = script.actors.find(({ role }) => role === subject)!;
          expect(sampleActor(actor, t + 0.2).root.speed, what).toBeGreaterThan(1);
          expect(actor.visible[1], what).toBeGreaterThanOrEqual(seconds);
        }
        if (kind === "throwing_line") {
          const throws = script.spareBalls
            .flat()
            .filter((ball) => ball.kind === "flight" && ball.t1 > t + 0.5 && ball.t0 < until - 0.5);
          expect(throws.length, what).toBeGreaterThanOrEqual(1);
        }
      });
    }
  });

  it("shows a game of catch from beside the dugout with both ends of a throw in the picture", () => {
    const script = build(42);
    const shot = script.shots.find(({ kind }) => kind === "throwing_line")!;
    for (const upright of [false, true]) {
      const { position, target, span } = frameShot(shot.kind, {
        ...{ subject: null, subjectYaw: 0, person: false, ball: null, ballLive: false },
        ...{ focus: shot.focus!, battingTeam: 0, upright },
      });
      const [ahead, across] = [target[0] - position[0], target[2] - position[2]];
      const metres = Math.hypot(ahead, across);
      const seen = ["LF", "CF"].filter((role) => {
        const { at } = sampleActor(script.actors.find((a) => a.role === role)!, shot.t).root;
        const [x, z] = [at[0] - position[0], at[1] - position[2]];
        const depth = (x * ahead + z * across) / metres;
        const aside = Math.abs(x * across - z * ahead) / metres;
        return depth > 0 && aside / depth < (span[0] / 2 - 0.4) / metres;
      });
      expect(seen, `${upright}`).toEqual(["LF", "CF"]);
    }
  });

  it("has the bullpens and the umpires in their places from the start", () => {
    for (const fromStands of [true, false]) {
      const { actors } = build(42, 23, fromStands);
      for (const team of [0, 1]) {
        const pen = actors.filter((actor) => actor.team === team && actor.role.startsWith("pen_"));
        expect(pen.length).toBeGreaterThan(2);
        for (const { visible } of pen) expect(visible[0]).toBe(0);
      }
      expect(actors.filter(({ role }) => role.startsWith("ump_")).length).toBe(4);
    }
  });

  it("gives everybody the hand and the glove they play with", () => {
    for (const seed of [42, 7, 3, 11, 12]) {
      const event = opening(seed);
      const next = buildPlayScript({ ...event }, { pacing: "realistic", stage: null });
      for (const actor of onTheGrass(build(seed)).filter(({ team }) => team === 1)) {
        const fielder = next.actors.find(({ role, team }) => role === actor.role && team === 1);
        if (fielder) expect(actor.throws, `${seed} ${actor.role}`).toBe(fielder.throws);
        expect(actor.equipment.glove).toBe("field");
      }
    }
  });

  it("puts the reserves on both benches for somebody in the stands", () => {
    const { actors } = build(42, 24, true);
    for (const team of [0, 1]) {
      const seated = actors.filter(
        (actor) => actor.team === team && actor.role.startsWith("bench_"),
      );
      expect(seated.length).toBeGreaterThan(0);
    }
  });

  it("keeps everyone apart and at a pace people can run", () => {
    const wrong: string[] = [];
    for (const [seed, seconds] of [
      [42, 23],
      [7, 11],
      [3, 12],
    ])
      for (let actors = onTheGrass(build(seed, seconds)), t = 0; t < seconds; t += 0.1) {
        const there = actors.filter(({ visible }) => t >= visible[0] && t < visible[1]);
        const spots = there.map((track) => sampleActor(track, t).root);
        spots.forEach((a, i) => {
          if (a.speed > 8) wrong.push(`${there[i].role} runs ${a.speed.toFixed(1)} m/s`);
          spots.slice(i + 1).forEach((b, k) => {
            const metres = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
            if (metres < 0.6)
              wrong.push(`${seed}: ${there[i].role} ${there[i + 1 + k].role} ${t.toFixed(1)}`);
          });
        });
      }
    expect(wrong).toEqual([]);
  });

  it("never lets a ball jump or stay behind", () => {
    const script = build(42);
    for (const segments of script.spareBalls) {
      const ball = { ...script, ball: segments };
      let last = sampleBall(ball, 0);
      for (let t = 0.02; t < script.duration; t += 0.02) {
        const now = sampleBall(ball, t);
        if (now && last)
          expect(Math.hypot(...now.map((v, i) => v - last![i])), t.toFixed(2)).toBeLessThan(0.8);
        last = now;
      }
      expect(segments[segments.length - 1].kind).toBe("held");
    }
  });
});
