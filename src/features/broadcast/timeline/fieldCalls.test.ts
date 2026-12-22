import { distance } from "@blipit/scene3d/field/geometry";
import { contactOf } from "@blipit/scene3d/timeline/contact";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { Cue } from "@blipit/scene3d/timeline/types";
import { filmUntil } from "@feat/broadcast/regressions/games.testHelper";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { buildPlayScript } from "./buildScript";
import { voiceOf, withFieldCalls } from "./fieldCalls";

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
      expect(t).toBeLessThan(flightOf(script)!.t1 - 1.8);
    });
  });

  it("only lets somebody claim a ball they are already standing under", () => {
    scripts.forEach((script) =>
      callsIn(script)
        .filter(({ call }) => call === "mine")
        .forEach(({ by, t, at }) => {
          const { to } = flightOf(script)!;
          expect(distance([at[0], at[2]], [to[0], to[2]])).toBeLessThan(4.01);
          expect(by).toBe(script.hit!.fielder);
          const actor = script.actors.find(({ role }) => role === by)!;
          expect(sampleRoot(actor, t).at).toEqual([at[0], at[2]]);
        }),
    );
  });

  it("never claims an extra-base hit or a home run", () => {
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
    scripts.forEach((script) => {
      const [mine, yours, ...more] = callsIn(script);
      if (yours?.call !== "yours") return;
      expect(more).toEqual([]);
      expect([mine.call, yours.call]).toEqual(["mine", "yours"]);
      expect(yours.by).not.toBe(mine.by);
      expect(voiceOf(yours.by)).not.toBe(voiceOf(mine.by));
      expect(yours.t).toBeGreaterThan(mine.t);
      expect(yours.t).toBeLessThan(flightOf(script)!.t1 - 1);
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
      await filmUntil(31, { count: 5, wanted: (event) => event.kind === "steal" })
    ).filter((script) => script.event.kind === "steal" && callsIn(script).length);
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
  let slow: PlayScript[];
  const catcherSays = (script: PlayScript) => callsIn(script).filter(({ by }) => by === "C");
  const runnersOn = ({ event }: PlayScript): boolean => event.before.baseLayout.some(Boolean);
  const pickedUp = (script: PlayScript) =>
    script.ball.findIndex(({ kind, t0 }) => kind === "held" && t0 > contactOf(script));
  beforeAll(async () => {
    const isSlow = (event: { kind: string; contact?: string | null }) =>
      event.kind === "pitch" && (event.contact === "bunt" || event.contact === "weak_grounder");
    slow = (await filmUntil(41, { count: 14, wanted: isSlow })).filter(({ event }) =>
      isSlow(event),
    );
  }, 120_000);

  it("has the catcher send the throw to first before it is picked up", () => {
    const told = slow.filter((script) => catcherSays(script).length);
    expect(told.length).toBeGreaterThan(0);
    told.forEach((script) => {
      const [{ call, t }, ...more] = catcherSays(script);
      expect(more).toEqual([]);
      expect(call).toBe("one");
      expect(t).toBeLessThan(script.ball[pickedUp(script)].t0);
    });
  });

  it("names no base with runners on, when the throw could go either way", () => {
    const either = slow.filter(runnersOn);
    expect(either.length).toBeGreaterThan(0);
    expect(either.flatMap(catcherSays)).toEqual([]);
  });

  it("sounds the same however the play ends", () => {
    slow.forEach((script) => {
      const picked = pickedUp(script);
      if (script.event.kind !== "pitch" || picked < 0) return;
      const results = [null, "single", "double"] as const;
      results.forEach((result) => {
        const other = {
          ...script,
          event: { ...script.event, result } as PitchEvent,
          ball: script.ball.slice(0, picked + 1),
          cues: script.cues.filter(({ kind }) => kind !== "player"),
        };
        expect(callsIn(withFieldCalls(other))).toEqual(callsIn(script));
      });
    });
  });
});

describe("at Fast", () => {
  it("nobody shouts, because it would run into the next play", async () => {
    const wanted = (event: { kind: string }) => event.kind === "steal";
    const events = (await filmUntil(31, { count: 2, wanted })).map(({ event }) => event);
    const fast = events.map((event) => buildPlayScript(event, { stage: null, pacing: "fast" }));
    expect(fast.flatMap(callsIn)).toEqual([]);
  }, 120_000);
});
