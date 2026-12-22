import { filmUntil } from "@feat/broadcast/regressions/games.testHelper";
import { beforeAll, describe, expect, it } from "vitest";

import { withBenchCall } from "./benchCalls";
import type { BenchLine, Cue, PlayScript } from "./types";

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

  it("tells a fielder to use two hands only under a high ball he has called for", () => {
    scripts.forEach((script) => {
      const said = saidIn(script).find(({ line }) => line === "hands");
      if (!said) return;
      const mine = script.cues.find((cue) => cue.kind === "player" && cue.call === "mine");
      expect(script.event.before.atBat).toBe(0);
      expect(mine!.t).toBeLessThan(said.t);
      expect(said.t).toBeLessThan(script.revealAt);
    });
    expect(saying("hands").length).toBeGreaterThan(0);
  });

  it("warns about a runner only with one on first, whatever he does next", () => {
    const warned = saying("runner");
    expect(warned.length).toBeGreaterThan(0);
    warned.forEach(({ event }) => {
      expect(event.before.atBat).toBe(0);
      expect(event.before.baseLayout[0]).toBeTruthy();
    });
  });

  it("changes nothing else about the play", () => {
    scripts.forEach((script) => {
      const quiet = { ...script, cues: script.cues.filter(({ kind }) => kind !== "bench") };
      expect(withBenchCall(quiet)).toEqual(script);
    });
  });
});
