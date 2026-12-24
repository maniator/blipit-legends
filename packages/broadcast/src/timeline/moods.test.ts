import { sampleBall } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { faceFor } from "./moods";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const REACTIONS = ["happy", "annoyed", "shouting"];
const face = (script: PlayScript, track: ActorTrack, t: number) =>
  faceFor(script, track, t, { ball: sampleBall(script, t), earlier: null });
const actor = (script: PlayScript, role: string) => script.actors.find((a) => a.role === role)!;
const resultOf = ({ event }: PlayScript) => (event.kind === "pitch" ? event.result : null);

describe("moods", () => {
  const scriptsOf = (seed: number): PlayScript[] => {
    let stage: Stage | null = null;
    return (playGame(seed).events as PlayEvent[]).map((event) => {
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      stage = stageAfter(script);
      return script;
    });
  };
  let scripts: PlayScript[] = [];
  beforeAll(() => {
    scripts = scriptsOf(42);
  });

  it("never gives a result away before it is public", () => {
    const leaks = scripts.flatMap((script) =>
      script.actors.flatMap((track) =>
        [0, 0.3, 0.6, 0.9, 0.999]
          .map((k) => k * script.revealAt)
          .filter((t) => REACTIONS.includes(face(script, track, t).mood))
          .map((t) => `#${script.event.seq} ${track.role} at ${t}`),
      ),
    );
    expect(leaks).toEqual([]);
  });

  it("annoys the batter who strikes out and pleases the pitcher", () => {
    const strikeouts = scripts.filter((s) => resultOf(s) === "strikeout" && !endsGame(s));
    expect(strikeouts.length).toBeGreaterThan(0);
    for (const script of strikeouts) {
      const t = script.revealAt + 1.5;
      expect(face(script, actor(script, "batter"), t).mood).toBe("annoyed");
      expect(["happy", "shouting"]).toContain(face(script, actor(script, "P"), t).mood);
    }
  });

  it("does the reverse for extra-base hits", () => {
    const hits = scripts.filter((s) => ["double", "triple", "homerun"].includes(resultOf(s) ?? ""));
    expect(hits.length).toBeGreaterThan(0);
    for (const script of hits.filter((s) => !endsGame(s))) {
      const t = script.revealAt + 1.5;
      expect(["happy", "shouting"]).toContain(face(script, actor(script, "batter"), t).mood);
      expect(face(script, actor(script, "P"), t).mood).toBe("annoyed");
    }
  });

  it("keeps a home run hitter smiling all the way around and into the dugout", () => {
    const homers = scriptsOf(7).filter((s) => resultOf(s) === "homerun");
    expect(homers.length).toBeGreaterThan(0);
    for (const script of homers) {
      const batter = actor(script, "batter");
      for (let t = script.revealAt + 1.5; t < script.duration; t += 1) {
        const { mood, intensity } = face(script, batter, t);
        expect(["happy", "shouting"], `${t}`).toContain(mood);
        expect(intensity, `${t}`).toBeGreaterThan(0.4);
      }
    }
  });

  it("carries a feeling into the next play until the pitch is near", () => {
    const i = scripts.findIndex(
      (s) => resultOf(s) === "strikeout" && s.event.after.atBat === s.event.battingTeam,
    );
    const [earlier, script] = [scripts[i], scripts[i + 1]];
    const mood = (t: number) =>
      faceFor(script, actor(script, "P"), t, { ball: null, earlier }).mood;
    expect(["happy", "shouting"]).toContain(mood(0));
    expect(face(script, actor(script, "P"), 0).mood).toBe("focused");
    expect(mood(script.revealAt - 0.01)).not.toBe("annoyed");
  });

  it("keeps umpires neutral and every value in range", () => {
    for (const script of scripts)
      for (const track of script.actors)
        for (const t of [0, script.revealAt + 1, script.duration]) {
          const cue = face(script, track, t);
          expect(cue.intensity).toBeGreaterThanOrEqual(0);
          expect(cue.intensity).toBeLessThanOrEqual(1);
          if (track.team === null) expect(REACTIONS).not.toContain(cue.mood);
        }
  });

  it("has the batter watch the pitcher's ball and the pitcher watch the plate", () => {
    const script = scripts.find((s) => s.event.kind === "pitch")!;
    const held = script.ball.find((b) => b.kind === "held" && b.by === "P")!;
    const t = Math.max(held.t0, held.t1 - 0.5);
    expect(face(script, actor(script, "batter"), t).lookAt).toEqual(sampleBall(script, t));
    expect(face(script, actor(script, "P"), t).lookAt?.[2]).toBeCloseTo(0);
  });
});

const endsGame = ({ event }: PlayScript) => event.kind === "pitch" && event.endsGame;
