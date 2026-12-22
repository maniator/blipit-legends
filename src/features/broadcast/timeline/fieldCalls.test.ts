import { distance } from "@feat/broadcast/field/geometry";
import { filmUntil } from "@feat/broadcast/regressions/games.testHelper";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { contactOf } from "./contact";
import { withFieldCalls } from "./fieldCalls";
import { sampleRoot } from "./sampling";
import type { Cue, PlayScript } from "./types";

type Call = Extract<Cue, { kind: "player" }>;
const callsIn = ({ cues }: PlayScript): Call[] =>
  cues.filter((cue): cue is Call => cue.kind === "player");
const flightOf = (script: PlayScript) => {
  const leg = script.ball.find(
    ({ kind, t0 }) => kind === "flight" && t0 >= contactOf(script) - 0.01,
  );
  return leg?.kind === "flight" ? leg : null;
};
const inPlay = (script: PlayScript): boolean =>
  script.event.kind === "pitch" && script.event.outcome === "in_play";
const popped = (event: PitchEvent): boolean => event.contact === "pop_up";

describe("what fielders shout", () => {
  let scripts: PlayScript[];
  beforeAll(async () => {
    scripts = await filmUntil(21, {
      count: 6,
      wanted: (event) => event.kind === "pitch" && popped(event),
    });
  }, 120_000);

  it("has somebody call for nearly every pop-up, and only while it is still up", () => {
    const pops = scripts.filter(({ event }) => event.kind === "pitch" && popped(event));
    const claimed = pops.filter((script) => callsIn(script).some(({ call }) => call === "mine"));
    expect(claimed.length).toBeGreaterThan(pops.length * 0.7);
    claimed.forEach((script) => {
      const { t } = callsIn(script)[0];
      expect(t).toBeGreaterThan(contactOf(script) + 0.5);
      expect(t).toBeLessThan(flightOf(script)!.t1 - 1);
    });
  });

  it("only lets somebody claim a ball they are already standing under", () => {
    scripts.forEach((script) =>
      callsIn(script)
        .filter(({ call }) => call === "mine")
        .forEach(({ by, t, at }) => {
          const { to } = flightOf(script)!;
          expect(distance([at[0], at[2]], [to[0], to[2]])).toBeLessThan(2.01);
          const actor = script.actors.find(({ role }) => role === by)!;
          expect(sampleRoot(actor, t).at).toEqual([at[0], at[2]]);
        }),
    );
  });

  it("never claims a ball that falls in or leaves the park", () => {
    const hits = scripts.filter(
      ({ event }) =>
        event.kind === "pitch" && ["double", "triple", "homerun"].includes(event.result ?? ""),
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.flatMap(callsIn)).toEqual([]);
  });

  it("leaves the ball to one player: another one near by says so, after the claim", () => {
    const answers = scripts
      .map(callsIn)
      .filter((calls) => calls.some(({ call }) => call === "yours"));
    expect(answers.length).toBeGreaterThan(0);
    answers.forEach(([mine, yours, ...more]) => {
      expect(more).toEqual([]);
      expect([mine.call, yours.call]).toEqual(["mine", "yours"]);
      expect(yours.by).not.toBe(mine.by);
      expect(yours.t).toBeGreaterThan(mine.t);
    });
  });

  it("changes nothing else about the play", () => {
    scripts.filter(inPlay).forEach((script) => {
      const quiet = { ...script, cues: script.cues.filter(({ kind }) => kind !== "player") };
      const again = withFieldCalls(quiet);
      expect(again).toEqual(script);
      expect(again.cues.map(({ t }) => t)).toEqual([...again.cues.map(({ t }) => t)].sort((a, b) => a - b)); // prettier-ignore
    });
  });
});

describe("a runner on the move", () => {
  it("is announced once he has broken for the base, and not before", async () => {
    const steals = (
      await filmUntil(31, { count: 2, wanted: (event) => event.kind === "steal" })
    ).filter(({ event }) => event.kind === "steal");
    expect(steals.length).toBeGreaterThan(0);
    steals.forEach((script) => {
      const breaks = script.actors
        .flatMap(({ segments }) => segments)
        .find(({ motion }) => motion === "runner_break")!;
      const [call, ...more] = callsIn(script);
      expect(more).toEqual([]);
      expect(call.call).toBe("going");
      expect(call.t).toBeGreaterThan(breaks.t0);
      expect(call.t).toBeLessThan(script.revealAt);
    });
  }, 120_000);
});

describe("a slow ball in front of the plate", () => {
  it("has the catcher name the base before it is picked up, and the throw goes there", async () => {
    const slow = (event: { kind: string; contact?: string | null }) =>
      event.kind === "pitch" && (event.contact === "bunt" || event.contact === "weak_grounder");
    const told = (await filmUntil(41, { count: 12, wanted: slow })).filter((script) =>
      callsIn(script).some(({ by }) => by === "C"),
    );
    expect(told.length).toBeGreaterThan(0);
    told.forEach((script) => {
      const [{ call, t }] = callsIn(script).filter(({ by }) => by === "C");
      const thrown = script.ball.find(
        (leg) => leg.kind === "flight" && leg.t0 > t && leg.to[1] > 0.3 && leg.from[1] > 0.5,
      );
      expect(["one", "two"]).toContain(call);
      expect(t).toBeLessThan(thrown!.t0);
    });
  }, 120_000);
});
