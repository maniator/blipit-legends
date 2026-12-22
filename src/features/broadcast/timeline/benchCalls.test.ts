import type { BenchLine, Cue } from "@blipit/scene3d/timeline/types";
import { filmUntil } from "@feat/broadcast/regressions/games.testHelper";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, describe, expect, it } from "vitest";

import { withBenchCall } from "./benchCalls";

type Said = Extract<Cue, { kind: "bench" }>;
const saidIn = ({ cues }: PlayScript): Said[] =>
  cues.filter((cue): cue is Said => cue.kind === "bench");

describe("what the home bench shouts", () => {
  let scripts: PlayScript[];
  const saying = (line: BenchLine) =>
    scripts.flatMap((script) =>
      saidIn(script)
        .filter((said) => said.line === line)
        .map(({ t }) => ({ t, script, event: script.event })),
    );
  beforeAll(async () => {
    scripts = await filmUntil(61, {
      count: 12,
      wanted: (event) => event.kind === "pitch" && event.contact === "pop_up",
    });
  }, 120_000);

  it("is at most one line per play, and nothing in most plays", () => {
    const counts = scripts.map((script) => saidIn(script).length);
    expect(Math.max(...counts)).toBe(1);
    expect(counts.filter(Boolean).length).toBeLessThan(scripts.length / 2);
  });

  it("praises the eye of a home hitter who let a ball go by, after the call", () => {
    const eyes = saying("eye");
    expect(eyes.length).toBeGreaterThan(0);
    eyes.forEach(({ t, script, event }) => {
      expect(event).toMatchObject({ kind: "pitch", outcome: "ball", before: { atBat: 1 } });
      expect(t).toBeGreaterThan(script.revealAt);
    });
  });

  it("has no cheerful word for a hitter who was hit by the ball, or is out on a foul bunt", () => {
    const after = (script: PlayScript, change: object) => {
      const event = { ...script.event, ...change } as PlayScript["event"];
      return saidIn(withBenchCall({ ...script, event, cues: [] }));
    };
    saying("eye").forEach(({ script }) => {
      expect(after(script, {})).toHaveLength(1);
      expect(after(script, { result: "walk", recorded: { call: "hitBatter" } })).toEqual([]);
    });
    const stays = saying("stay");
    expect(stays.length).toBeGreaterThan(0);
    stays.forEach(({ script }) => expect(after(script, { result: "strikeout" })).toEqual([]));
  });

  it("tells a fielder to use two hands only under a high ball he has called for", () => {
    let hands = 0;
    scripts.forEach((script) => {
      const said = saidIn(script).find(({ line }) => line === "hands");
      if (!said) return;
      hands++;
      const mine = script.cues.find((cue) => cue.kind === "player" && cue.call === "mine");
      expect(script.event.before.atBat).toBe(0);
      expect(mine!.t).toBeLessThan(said.t);
      expect(said.t).toBeLessThan(script.revealAt);
    });
    expect(hands).toBeGreaterThan(0);
  });

  it("warns about a runner only with one on first, whatever he does next", () => {
    const warned = saying("runner");
    expect(warned.length).toBeGreaterThan(0);
    warned.forEach(({ event }) => {
      expect(event.before.atBat).toBe(0);
      expect(event.before.baseLayout[0]).toBeTruthy();
    });
  });

  it("says the same before the result, whatever the result is", () => {
    const early = (script: PlayScript) => saidIn(script).filter(({ t }) => t < 1);
    const results = [
      { outcome: "ball", result: null },
      { outcome: "foul", result: null },
      { outcome: "strike", result: "strikeout" },
      { outcome: "ball", result: "walk" },
      { outcome: "in_play", result: "single" },
    ];
    let said = 0;
    scripts.forEach((script) => {
      if (script.event.kind !== "pitch") return;
      const expected = early(script);
      said += expected.length;
      const quiet = script.cues.filter(({ kind }) => kind !== "bench" && kind !== "player");
      results.forEach((ending) => {
        const event = { ...script.event, ...ending } as PlayScript["event"];
        expect(early(withBenchCall({ ...script, event, cues: quiet }))).toEqual(expected);
      });
      const steal = { ...script.event, kind: "steal" } as unknown as PlayScript["event"];
      expect(early(withBenchCall({ ...script, event: steal, cues: quiet }))).toEqual(expected);
    });
    expect(said).toBeGreaterThan(20);
  });

  it("changes nothing else about the play", () => {
    scripts.forEach((script) => {
      const quiet = { ...script, cues: script.cues.filter(({ kind }) => kind !== "bench") };
      expect(withBenchCall(quiet)).toEqual(script);
    });
  });
});
