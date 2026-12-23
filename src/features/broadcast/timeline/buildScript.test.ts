import { BASES, distance } from "@blipit/scene3d/field/geometry";
import {
  bodyAt,
  sampleActor,
  sampleBall,
  sampleRoot,
  toWorld,
} from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import { isBelow } from "./dugoutWay";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

/** Set to sample every play instead of a third of them. */
const STRESS = Boolean(process.env.BROADCAST_STRESS);
/** Looks differ from game to game; another value here films the same games another way. */
const GAME = process.env.BROADCAST_GAME ?? "test-game";
const STEP = 0.08;
const SEEDS = [11, 42, 777];

interface Shown {
  script: PlayScript;
  stage: Stage | null;
}

/** Scripts for a whole game, each continuing from the last, as the director builds them. */
const broadcast = (events: PlayEvent[], pacing: "realistic" | "brisk" | "fast"): Shown[] => {
  let stage: Stage | null = null;
  return events.map((played) => {
    const before = { ...played.before, gameInstanceId: GAME };
    const event = { ...played, before } as PlayEvent;
    const shown = { script: buildPlayScript(event, { stage, pacing }), stage };
    stage = stageAfter(shown.script);
    return shown;
  });
};

const label = ({ event }: PlayScript): string =>
  `#${event.seq} ${event.kind} ${"outcome" in event ? `${event.outcome}/${event.contact}/${event.result}` : ""}`;

const hips = (script: PlayScript, i: number, t: number) => {
  const track = script.actors[i];
  return toWorld(sampleRoot(track, t), track.physique.height, bodyAt(track, t).pelvis);
};

let games: Shown[][];
let all: Shown[];

// Sampling every athlete through whole games takes a while on shared CI machines.
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeAll(async () => {
  games = [];
  for (const seed of SEEDS) {
    await takeTurn();
    games.push(broadcast(playGame(seed).events, "realistic"));
  }
  all = games.flat();
});

describe("buildPlayScript over complete games", () => {
  it("is deterministic", () => {
    const { events } = playGame(SEEDS[0]);
    const again = broadcast(events.slice(0, 40), "realistic").map((s) => s.script);
    expect(again.map((s) => JSON.stringify([s.actors, s.ball, s.cues]))).toEqual(
      games[0].slice(0, 40).map(({ script: s }) => JSON.stringify([s.actors, s.ball, s.cues])),
    );
  });

  it("reveals each outcome exactly once, inside the script", () => {
    for (const { script } of all) {
      const reveals = script.cues.filter((c) => c.kind === "reveal");
      expect(reveals, label(script)).toHaveLength(1);
      expect(reveals[0].t).toBe(script.revealAt);
      expect(script.revealAt).toBeGreaterThan(0);
      expect(script.revealAt).toBeLessThanOrEqual(script.duration);
      expect(script.duration).toBeLessThan(85);
    }
  });

  it("holds every reaction back until the outcome is public", () => {
    for (const { script } of all) {
      for (const cue of script.cues) {
        if (cue.t >= script.revealAt) continue;
        if (cue.kind === "booth") expect(["result", "aftermath", "final"]).not.toContain(cue.beat);
        if (cue.kind === "crowd")
          expect(["anticipate", "cheer", "gasp", "stretch"]).toContain(cue.reaction);
      }
    }
  });

  it("never moves anyone faster than a person can move", async () => {
    const problems: string[] = [];
    // Every steal and ball in play; a few routine pitches stand for the rest.
    const picked = all.filter(({ script }, n) => {
      const { event } = script;
      return event.kind === "steal" || ("contact" in event && event.contact) || n % 40 === 0;
    });
    for (const { script } of picked.filter((_, n) => n % 3 === 0 || STRESS)) {
      await takeTurn();
      const from = Math.max(0, script.highlight[0]);
      script.actors.forEach((track, i) => {
        if (track.path.length < 3) return;
        let previous = hips(script, i, from);
        let worst = "";
        let top = 10.5;
        const until = Math.min(script.duration, track.visible[1]);
        for (let t = from + STEP; t < until; t += STEP) {
          const now = hips(script, i, t);
          const speed = Math.hypot(now[0] - previous[0], now[2] - previous[2]) / STEP;
          if (!(speed < top)) {
            top = speed;
            worst = `${label(script)} ${track.role} ${speed.toFixed(1)} m/s at ${t.toFixed(2)}`;
          }
          previous = now;
        }
        if (worst) problems.push(worst);
      });
    }
    expect(problems.slice(0, 12)).toEqual([]);
  });

  it("picks everyone up where the last play left them", () => {
    const problems: string[] = [];
    for (const { script, stage } of all) {
      if (!stage) continue;
      for (const was of stage.players) {
        const now = script.actors.find((a) => a.playerId === was.playerId && a.team === was.team);
        if (!now || !was.playerId) continue;
        // Went down the steps unseen and has sat down since.
        if (now.role.startsWith("bench_") && now.visible[0] > 0.3) continue;
        // Was only kept in the dugout, unseen, until the sides changed over.
        if (isBelow(was.at, was.team)) continue;
        const gap = distance(sampleActor(now, 0).root.at, was.at);
        if (gap > 0.05)
          problems.push(`${label(script)} ${was.role}→${now.role} ${gap.toFixed(1)} m`);
      }
    }
    expect(problems.slice(0, 12)).toEqual([]);
  });

  it("never shows one player twice", () => {
    for (const { script } of all) {
      const ids = script.actors.map((a) => a.playerId && `${a.team}:${a.playerId}`).filter(Boolean);
      expect(new Set(ids).size, label(script)).toBe(ids.length);
    }
  });

  it("keeps the ball in one piece from hand to bat to glove", () => {
    const problems: string[] = [];
    for (const { script } of all) {
      for (let i = 1; i < script.ball.length; i++) {
        const [before, after] = [script.ball[i - 1], script.ball[i]];
        // A foul ball is out of play; the umpire hands out another.
        if (before.kind === "dead") continue;
        const a = sampleBall(script, after.t0 - 1e-4);
        const b = sampleBall(script, after.t0 + 1e-4);
        if (!a || !b) continue;
        const gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const limit = 0.3;
        if (gap > limit)
          problems.push(`${label(script)} ${before.kind}→${after.kind} ${gap.toFixed(2)} m`);
      }
    }
    expect(problems.slice(0, 12)).toEqual([]);
  });

  it("leaves runners on the bases the simulator put them on", () => {
    const problems: string[] = [];
    for (const { script } of all) {
      const { event } = script;
      if ((event.kind !== "pitch" && event.kind !== "steal") || event.endsHalf) continue;
      // On a walk-off everybody runs to the celebration instead.
      if (event.endsGame) continue;
      for (const move of event.moves) {
        if (move.to === "out" || move.to === "home") continue;
        const role = move.from === "batter" ? "batter" : `runner_${move.from + 1}`;
        const track = script.actors.find((a) => a.role === role)!;
        const last = track.path[track.path.length - 1];
        const gap = distance(last.at, BASES[move.to]);
        if (gap > 5)
          problems.push(`${label(script)} ${role}→${move.to} ends ${gap.toFixed(1)} m off`);
      }
    }
    expect(problems.slice(0, 12)).toEqual([]);
  });

  it("starts every steal from the lead, not from the next base", () => {
    const steals = all.filter(({ script }) => script.event.kind === "steal");
    expect(steals.length).toBeGreaterThan(0);
    for (const { script } of steals) {
      const event = script.event as Extract<PlayEvent, { kind: "steal" }>;
      const move = event.moves.find((m) => m.to !== m.from)!;
      const from = move.from as 0 | 1;
      const track = script.actors.find((a) => a.role === `runner_${from + 1}`)!;
      const breaking = track.segments.find((s) => s.motion === "runner_break")!;
      const slide = track.segments.find((s) => s.motion.startsWith("slide_"))!;
      const lead = distance(sampleActor(track, breaking.t0).root.at, BASES[from]);
      expect(lead).toBeLessThan(5);
      expect(slide.t0 - breaking.t0).toBeGreaterThan(2);
      // "There goes the runner!" belongs to the first steps, not to the slide.
      const going = script.cues.find((cue) => cue.kind === "booth" && cue.beat === "contact")!;
      expect(going.t - breaking.t0).toBeGreaterThanOrEqual(0);
      expect(going.t - breaking.t0).toBeLessThan(0.3);
      expect(distance(sampleActor(track, slide.t0).root.at, BASES[from + 1])).toBeLessThan(6);
    }
  });
});

describe("pacing", () => {
  it("shortens the wait between pitches, not the baseball", () => {
    const { events } = playGame(SEEDS[1]);
    const total = (pacing: "realistic" | "brisk" | "fast") =>
      broadcast(events, pacing).reduce((sum, s) => sum + s.script.duration, 0) / events.length;
    const [realistic, brisk, fast] = [total("realistic"), total("brisk"), total("fast")];
    expect(realistic).toBeGreaterThan(brisk);
    expect(brisk).toBeGreaterThan(fast);
    // Seconds for each play, walks and changes of side included: a game takes about 80 minutes.
    expect(realistic).toBeLessThan(22);
  });
});

describe("seat continuity", () => {
  it("does not mark the first shown play as a skip when there is no prior stage", () => {
    const first = playGame(11).events.find((event) => event.kind !== "session")!;
    const script = buildPlayScript(first, { stage: null, pacing: "realistic", fromStands: true });
    expect(script.skips).toBeFalsy();
  });
});
