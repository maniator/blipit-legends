import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { distance } from "@blipit/scene3d/field/geometry";
import { turnSeconds } from "@blipit/scene3d/motion";
import {
  bodyAt,
  sampleActor,
  sampleRoot,
  sampleSpareBall,
  toWorld,
  turnBy,
} from "@blipit/scene3d/timeline/sampling";
import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it, vi } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame } from "../regressions/games.testHelper";
import { castFor } from "./stage";
import type * as Warmups from "./warmups";

/** Between innings: people throw and catch for real, stay out of the way and hold nothing up. */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

/** Switches warm-ups off, to compare a game with and without them. */
const still = vi.hoisted(() => ({ on: false }));
vi.mock("./warmups", async (original) => {
  const real = await original<typeof Warmups>();
  return {
    ...real,
    warmUp: (...args: Parameters<typeof real.warmUp>) =>
      still.on ? { armed: 0, moments: [] } : real.warmUp(...args),
    roundTheHorn: (...args: Parameters<typeof real.roundTheHorn>) =>
      still.on ? null : real.roundTheHorn(...args),
  };
});

/** The last four each had a ball going through somebody once. */
const SEEDS = [42, 777, 3, 34, 144, 233];
/** Balls on the field: bullpens have their own, and go on throwing while the game does. */
const onField = (script: PlayScript): PlayScript["spareBalls"] =>
  script.spareBalls.filter(([first]) => first.kind !== "held" || !first.by.startsWith("pen_"));
const film = (pacing: Exclude<Pacing, "instant">): PlayScript[] =>
  SEEDS.flatMap((seed) => filmGame(seed, pacing));

const releaseOf = ({ actors }: PlayScript): number => {
  const pitcher = actors.find(({ role }) => role === "P")!;
  const delivery = pitcher.segments.filter(({ motion }) => /^pitch_(windup|stretch)/.test(motion));
  return delivery[delivery.length - 1]?.t0 ?? 0;
};
const isBreak = ({ cues }: PlayScript): boolean =>
  cues.some(
    (cue) => cue.kind === "booth" && ["half_break", "stretch", "welcome"].includes(cue.beat),
  );
const label = ({ event }: PlayScript, what: string, t: number): string =>
  `#${event.seq} inning ${event.inning} ${what} at ${t.toFixed(1)}`;
const apart = (a: Vec3, b: Vec3): number => Math.hypot(...a.map((v, i) => v - b[i]));

let scripts: PlayScript[];
let breaks: PlayScript[];
beforeAll(() => {
  scripts = film("realistic");
  breaks = scripts.filter(isBreak);
});

it("gets pitcher, infield and outfield loose in nearly every break", () => {
  const share = (test: (script: PlayScript) => boolean) =>
    breaks.filter(test).length / breaks.length;
  const starts = (role: string) => (script: PlayScript) =>
    onField(script).some(([first]) => first.kind === "held" && first.by === role);
  expect(breaks.length).toBeGreaterThan(45);
  expect(share(starts("P"))).toBeGreaterThan(0.9);
  expect(share(starts("1B"))).toBeGreaterThan(0.8);
  expect(share((s) => starts("LF")(s) || starts("RF")(s))).toBeGreaterThan(0.6);
  expect(share((s) => onField(s).length <= 3)).toBe(1);
});

it("clears every ball away before the pitcher starts the first delivery", () => {
  for (const script of breaks)
    for (const ball of onField(script)) {
      const end = ball[ball.length - 1].t1;
      expect(end, label(script, "ball", end)).toBeLessThan(releaseOf(script) + 0.6);
    }
});

it("has everyone back in place for it", () => {
  const problems: string[] = [];
  for (const script of breaks) {
    const t = releaseOf(script);
    for (const { role, at } of castFor(script.event.before)) {
      const track = script.actors.find((a) => a.role === role);
      const off = track ? distance(sampleRoot(track, t).at, at) : 0;
      // Nobody marks a fielder's spot in the grass; the plate and the rubber are another matter.
      const exact = /^(P$|C$|batter|runner)/.test(role);
      if (role !== "on_deck" && off > (exact ? 0.6 : 1.2))
        problems.push(`${label(script, role, t)}: ${off.toFixed(1)} m`);
    }
  }
  expect(problems.slice(0, 10)).toEqual([]);
});

it("moves each ball from hand to glove without a jump", () => {
  const problems: string[] = [];
  for (const script of breaks)
    script.spareBalls.forEach((ball, n) =>
      ball.slice(1).forEach(({ t0, kind }) => {
        const [a, b] = [-1e-4, 1e-4].map((d) => sampleSpareBall(script, n, t0 + d)!);
        if (apart(a, b) > 0.3)
          problems.push(`${label(script, kind, t0)}: ${apart(a, b).toFixed(2)} m`);
      }),
    );
  expect(problems.slice(0, 10)).toEqual([]);
});

it("throws the way people face, and never through anybody", () => {
  const problems: string[] = [];
  const horn = scripts.filter((s) => !isBreak(s));
  for (const script of [...breaks, ...horn]) {
    const live = releaseOf(script);
    [script.ball, ...script.spareBalls].forEach((ball) =>
      ball.forEach((seg, i) => {
        if (seg.kind !== "flight" || seg.t0 > live) return;
        const [from, to] = [ball[i - 1], ball.slice(i).find((s) => s.kind === "held")];
        if (from?.kind === "held") {
          const { yaw } = sampleRoot(script.actors.find((a) => a.role === from.by)!, seg.t0);
          const off = Math.atan2(seg.to[0] - seg.from[0], seg.to[2] - seg.from[2]) - yaw;
          const turned = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * (180 / Math.PI);
          if (turned > 25)
            problems.push(`${label(script, from.by, seg.t0)}: ${turned.toFixed(0)}° off`);
        }
        const thrower = ball
          .slice(0, i)
          .filter((s) => s.kind === "held")
          .pop();
        const busy = [thrower, to].map((s) => (s?.kind === "held" ? s.by : null));
        for (let t = seg.t0; t < seg.t1; t += 0.03) {
          const k = (t - seg.t0) / (seg.t1 - seg.t0);
          const x = seg.from[0] + (seg.to[0] - seg.from[0]) * k;
          const z = seg.from[2] + (seg.to[2] - seg.from[2]) * k;
          const d = seg.t1 - seg.t0;
          const y =
            seg.from[1] + (seg.to[1] - seg.from[1]) * k + 0.5 * seg.accel[1] * d * d * (k * k - k);
          for (const track of script.actors) {
            if (busy.includes(track.role) || t < track.visible[0] || t > track.visible[1]) continue;
            const { at } = sampleRoot(track, t);
            if (y < 2.1 && Math.hypot(at[0] - x, at[1] - z) < 0.6) {
              problems.push(`${label(script, `${busy[0]}→${busy[1]}`, t)} hits ${track.role}`);
              return;
            }
          }
        }
      }),
    );
  }
  expect(problems.slice(0, 15)).toEqual([]);
});

it("lets the side going off pass the fielders without running into them", () => {
  const problems = new Set<string>();
  for (const script of breaks) {
    const leaving = script.actors.filter(({ role }) => role.startsWith("exit_"));
    const posted = script.actors.filter(({ role }) => /^(P|C|1B|2B|3B|SS|LF|CF|RF)$/.test(role));
    for (const exit of leaving)
      for (const fielder of posted)
        // Some change places right beside each other, and part at once.
        for (let t = exit.visible[0] + 0.5; t < exit.visible[1]; t += 0.1) {
          const [a, b] = [sampleRoot(exit, t), sampleRoot(fielder, t)];
          // Two people on the move can step aside for each other; one standing still can't.
          if (b.speed < 0.1 && distance(a.at, b.at) < 0.7)
            problems.add(
              `#${script.event.seq} inning ${script.event.inning} ${exit.role} ${fielder.role}`,
            );
        }
  }
  expect([...problems].slice(0, 10)).toEqual([]);
});

it("moves nobody faster than they can run", () => {
  const problems: string[] = [];
  const step = 0.1;
  for (const script of breaks.filter((_, n) => n % 4 === 0))
    for (const track of script.actors) {
      let was: Vec3 | null = null;
      for (let t = track.visible[0]; t < Math.min(releaseOf(script), track.visible[1]); t += step) {
        const now = toWorld(sampleRoot(track, t), track.physique.height, bodyAt(track, t).pelvis);
        const speed = was ? Math.hypot(now[0] - was[0], now[2] - was[2]) / step : 0;
        if (speed > 8) problems.push(`${label(script, track.role, t)}: ${speed.toFixed(1)} m/s`);
        was = now;
      }
    }
  expect(problems.slice(0, 10)).toEqual([]);
});

/** Seen in a clip: the pitcher whipped half round in a quarter of a second as the ball came in. */
it("gives people time to turn round before they throw or catch", () => {
  const warming = new Set(["warmup_throw", "field_catch_chest", "field_catch_high", "field_tag"]);
  const problems: string[] = [];
  let turns = 0;
  for (const script of breaks)
    for (const { role, path, segments } of script.actors)
      path.slice(1).forEach((key, i) => {
        const from = path[i];
        const turn = Math.abs(turnBy(0, (key.yaw ?? 0) - (from.yaw ?? 0), 1));
        if (key.t > releaseOf(script) || distance(from.at, key.at) > 0.02 || turn < 1.2) return;
        const { motion } = segments.filter(({ t0 }) => t0 <= key.t + 0.02).pop()!;
        turns += 1;
        if (warming.has(motion) && key.t - from.t < 0.7 * turnSeconds(turn))
          problems.push(`${label(script, role, key.t)}: ${motion}, ${turn.toFixed(1)} radians`);
      });
  expect(turns).toBeGreaterThan(100);
  expect(problems.slice(0, 10)).toEqual([]);
});

/** Seen in a clip: after a throw, a fielder spun round, walked half a step and spun back. */
it("lets nobody whirl round to walk a step or two", () => {
  const problems: string[] = [];
  for (const script of breaks)
    for (const { role, path } of script.actors) {
      if (!/^(1B|2B|3B|SS|LF|CF|RF)$/.test(role)) continue;
      const about = path.filter(({ t }) => t > 8 && t < releaseOf(script));
      about.forEach((key, i) => {
        const soon = about.slice(i).filter(({ t }) => t < key.t + 2.5);
        const turned = (n: number) => Math.abs(turnBy(0, (soon[n].yaw ?? 0) - (key.yaw ?? 0), 1));
        const away = soon.findIndex((_, n) => turned(n) > 2.6);
        const back = away < 0 ? -1 : soon.findIndex((_, n) => n > away && turned(n) < 0.5);
        if (back < 0) return;
        if (distance(key.at, soon[back].at) < 1) problems.push(label(script, role, key.t));
      });
    }
  expect(problems.slice(0, 10)).toEqual([]);
});

it("has the pitcher take the sign before the first pitch, facing the plate", () => {
  const signs = breaks.filter(({ actors }) =>
    actors.some(
      ({ role, segments }) => role === "P" && segments.some((s) => /sign/.test(s.motion)),
    ),
  );
  expect(signs.length / breaks.length).toBeGreaterThan(0.95);
  const problems = signs.flatMap((script) => {
    const { segments, ...track } = script.actors.find(({ role }) => role === "P")!;
    const { t0 } = segments.find(({ motion }) => motion.startsWith("pitch_sign"))!;
    const { yaw } = sampleRoot({ ...track, segments }, t0);
    return Math.abs(turnBy(0, yaw, 1)) > 0.3 ? [label(script, "P", t0)] : [];
  });
  expect(problems).toEqual([]);
});

/** They may pass behind the umpire on the way to the far box, but not wait beside the plate. */
it("keeps the first hitter from standing at the plate until the warm-up pitches are over", () => {
  const problems = breaks.flatMap((script) =>
    script.spareBalls.flatMap((ball) =>
      ball.flatMap((seg, i) => {
        const thrower = ball[i - 1];
        const pitched =
          seg.kind === "flight" &&
          thrower?.kind === "held" &&
          thrower.by === "P" &&
          seg.to[2] > 0.5;
        const batter = script.actors.find(({ role }) => role === "batter")!;
        const { at, speed } = sampleRoot(batter, seg.t0);
        return pitched && speed < 0.3 && distance(at, [0, 0]) < 3
          ? [label(script, "batter", seg.t0)]
          : [];
      }),
    ),
  );
  expect(problems).toEqual([]);
});

it("sends the ball round the infield after a strikeout with nobody on", () => {
  const horns = scripts.filter((script) => {
    const early = script.ball.filter((s) => s.t0 < releaseOf(script) - 1);
    return !isBreak(script) && early.filter((s) => s.kind === "flight").length >= 3;
  });
  expect(horns.length).toBeGreaterThan(5);
  for (const script of horns) {
    const before = scripts[scripts.indexOf(script) - 1];
    const calls = before.cues.map((cue) => (cue.kind === "umpire" ? cue.call : null));
    expect(calls).toContain("strikeout");
    const { event } = script;
    expect(event.before.outs).toBeGreaterThan(0);
    expect(event.before.baseLayout.some(Boolean)).toBe(false);
  }
});

it("adds nothing to a game, and leaves the faster speeds alone", async () => {
  for (const pacing of ["realistic", "brisk", "fast"] as const) {
    const lengths = () =>
      filmGame(42, pacing).map(({ duration, ball }) => ({
        duration,
        // Whose hands the ball goes through in the play itself.
        hands: ball
          .flatMap((s) => (s.kind === "held" ? [s.by] : []))
          .slice(-2)
          .join(),
      }));
    await takeTurn();
    const lively = lengths();
    still.on = true;
    await takeTurn();
    const quiet = lengths();
    still.on = false;
    // After a throw round the infield, fielders start the next play a step from where they would
    // have been, and reach the ball a moment sooner or later.
    const extra = lively.map(({ duration }, i) => duration - quiet[i].duration);
    // That step can also decide whether a fielder takes the ball to the bag or throws it there.
    const others = lively.filter(({ hands }, i) => hands !== quiet[i].hands);
    expect(others.length).toBeLessThan(3);
    extra.forEach((seconds, i) =>
      expect(Math.abs(seconds)).toBeLessThan(lively[i].hands === quiet[i].hands ? 1 : 2),
    );
    expect(Math.abs(extra.reduce((sum, seconds) => sum + seconds, 0))).toBeLessThan(2);
  }
  for (const script of filmGame(42, "fast")) expect(onField(script)).toEqual([]);
});
