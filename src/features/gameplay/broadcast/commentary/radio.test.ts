import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";
import { getRngState } from "@shared/utils/rng";
import { expect, it } from "vitest";

import { installNeuralRenderer } from "./neural";
import { buildCommentary } from "./plan";

function pitch(): SimulationEvent {
  const before = createFreshGameState(["ct_east", "ct_west"], ["Pilots", "Owls"]);
  before.lineupOrder = [["a"], ["d"]];
  before.rosterPitchers = [[], ["p"]];
  before.playerOverrides = [{ a: { nickname: "Anna Reyes" } }, { p: { nickname: "Joe Kind" } }];
  return {
    before,
    after: { ...before, balls: 1, pitchKey: 4 },
    outcome: { kind: "ball", pitchType: "fastball", swung: false },
    sequence: 1,
  };
}

const radio = (event: SimulationEvent) => buildCommentary([event], { speed: 700, style: "radio" })!;

it("gives radio listeners the opening matchup and the exact count while TV leaves space", () => {
  const event = pitch();
  expect(buildCommentary([event], { speed: 700 })).toBeNull();
  const plan = radio(event);
  expect(plan.call).toMatch(/one and oh/i);
  expect(plan.analysis).toMatch(/Joe Kind.*Anna Reyes/i);
  expect(buildCommentary([event], { speed: 150, style: "radio" })).toBeNull();
  expect(buildCommentary([event], { speed: 0, style: "radio" })).toBeNull();
});

it("describes previous appearances without inventing the order of two log types", () => {
  const event = pitch();
  event.before.playLog = [
    { team: 0, half: 0, inning: 1, batterNum: 1, playerId: "a", runs: 0, event: Hit.Double },
  ];
  event.before.outLog = [{ team: 0, batterNum: 1, playerId: "a" }];
  const seed = getRngState();
  const { analysis } = radio(event);
  expect(analysis).toMatch(/Anna Reyes.*one for two.*double/i);
  expect(analysis).not.toMatch(/last|previous/i);
  expect(getRngState()).toBe(seed);
});

it("reports the situation after an out, including runners in scoring position", () => {
  const event = pitch();
  const out: SimulationEvent = {
    ...event,
    outcome: { kind: "flyout", contact: "line" },
    after: { ...event.before, baseLayout: [1, 1, 0], outs: 1 },
  };
  expect(radio(out).analysis).toMatch(/one (?:out|away).*first and second/i);
});

it("keeps the count on two-strike fouls and identifies a new three-two count", () => {
  const event = pitch();
  const foul: SimulationEvent = {
    ...event,
    outcome: { kind: "foul", swung: true },
    before: { ...event.before, balls: 1, strikes: 2 },
    after: { ...event.after, balls: 1, strikes: 2 },
  };
  expect(radio(foul).call).toMatch(/foul.*one and two/i);
  expect(
    radio({ ...foul, before: { ...foul.before, balls: 3 }, after: { ...foul.after, balls: 3 } })
      .call,
  ).toMatch(/full count|three and two/i);
});

it.each([700, 1200, 6500])(
  "puts a tying sacrifice fly and the score in one radio call at %i",
  (speed) => {
    const source = pitch();
    const before: SimulationEvent["before"] = {
      ...source.before,
      inning: 8,
      score: [1, 2],
      outs: 1,
      baseLayout: [0, 0, 1],
    };
    const event: SimulationEvent = {
      ...source,
      before,
      after: {
        ...before,
        pitchKey: before.pitchKey + 1,
        score: [2, 2],
        outs: 2,
        baseLayout: [0, 0, 0],
        outLog: [{ team: 0, batterNum: 1, playerId: "a", isSacFly: true }],
      },
      outcome: { kind: "flyout", contact: "deep" },
    };
    const tv = buildCommentary([event], { speed, recorded: true })!;
    const call = buildCommentary([event], {
      speed,
      recorded: true,
      style: "radio",
      conversation: {},
    })!;
    expect(call.call).toMatch(/sacrifice fly.*Anna Reyes.*tied at two/i);
    expect(call.delayMs).toBe(tv.delayMs);
    expect(call.analysis).toBeUndefined();
    expect(tv.analysis).toBe("We're tied at two.");
    expect(tv.call).not.toMatch(/tied/);
    const muted = buildCommentary([event], { speed, style: "radio", leadMuted: true });
    expect(muted?.analysis).toBe("We're tied at two.");
    const ordinary = { ...event, after: { ...event.after, outLog: [] } };
    expect(radio(ordinary).call).not.toMatch(/sacrifice/i);
  },
);

it("gives the installed partner the score after a matched one-run hit on Classic radio", () => {
  const game = pitch();
  const options = { speed: 700, style: "radio", recorded: true } as const;
  const read = (play: SimulationEvent) => buildCommentary([play], options)!;
  const one: SimulationEvent = {
    ...game,
    outcome: { kind: "single", contact: "ground" },
    before: { ...game.before, baseLayout: [0, 1, 0], score: [1, 0] },
    after: { ...game.after, baseLayout: [1, 0, 0], score: [2, 0] },
  };
  const original = read(one);
  const uninstall = installNeuralRenderer(async () => {
    throw Error("planning cannot render");
  });
  try {
    const result = read(one);
    expect(result.recordings).toEqual({
      call: "runSingle",
      detail: "Anna Reyes makes it two to nothing, Pilots.",
    });
    // A device lead bypasses the recording and still needs both facts.
    expect(result.call).toBe("Anna Reyes singles! Pilots, two to nothing.");
    expect(result.delayMs).toBe(original.delayMs);
    expect(result.exchangeMs).toBe(original.exchangeMs);
    expect(
      read({
        ...one,
        outcome: { kind: "double", contact: "line" },
        before: { ...one.before, score: [1, 2] },
        after: { ...one.after, score: [2, 2] },
      }).recordings,
    ).toEqual({ call: "runDouble", detail: "Anna Reyes ties it at two." });
    expect(
      read({
        ...one,
        outcome: { kind: "triple", contact: "deep" },
        before: { ...one.before, score: [1, 3] },
        after: { ...one.after, score: [2, 3] },
      }).recordings,
    ).toEqual({ call: "runTriple", detail: "Anna Reyes makes it three to two, Owls." });
    expect(
      read({ ...one, outcome: { kind: "single", contact: "ground", bunt: true } }).recordings,
    ).toBeUndefined();
    expect(
      read({
        ...one,
        before: { ...one.before, baseLayout: [0, 1, 1] },
        after: { ...one.after, score: [3, 0] },
      }).recordings,
    ).toBeUndefined();
  } finally {
    uninstall();
  }
  expect(read(one).recordings).toBeUndefined();
});

it("includes the new lead in the same radio turn without awarding an RBI", () => {
  const event = pitch();
  const result = radio({
    ...event,
    outcome: { kind: "fielder-choice", contact: "ground" },
    after: { ...event.after, score: [1, 0] },
  });
  expect(result.call).toMatch(/fielder's choice.*Pilots.*one to nothing/i);
  expect(result.call).not.toMatch(/RBI|drives in/i);
  expect(result.analysis).toBeUndefined();
});

it("leaves room for team names on a one-run hit and counts multiple runners", () => {
  const event = pitch();
  const outcome = { kind: "single", contact: "ground" } as const;
  const single = radio({ ...event, outcome, after: { ...event.after, score: [1, 0] } });
  expect(single.call).toBe("Anna Reyes singles! Pilots, one to nothing.");
  const two = radio({ ...event, outcome, after: { ...event.after, score: [2, 0] } });
  expect(two.call).toMatch(/Two score on a single! Pilots, two to nothing/i);
});

it("covers a device lead when a recorded tie reaction is available but does not play", () => {
  const source = pitch();
  const event: SimulationEvent = {
    ...source,
    before: { ...source.before, inning: 8, score: [1, 2] },
    after: { ...source.after, inning: 8, score: [2, 2] },
    outcome: { kind: "single", contact: "ground" },
  };
  const result = buildCommentary([event], { speed: 1200, recorded: true, style: "radio" })!;
  expect(result.call).toMatch(/Anna Reyes singles.*tied at two/i);
  expect(result.analysis).toBeUndefined();
  expect(result.recordings).toEqual({
    call: "tieGame",
    detail: expect.stringMatching(/Anna Reyes.*two apiece/i),
  });
});

it("never displaces a final or a score change", () => {
  const event = pitch();
  expect(
    radio({
      ...event,
      before: { ...event.before, atBat: 1, inning: 9 },
      outcome: { kind: "home-run", contact: "deep" },
      after: { ...event.after, atBat: 1, inning: 9, score: [0, 1], gameOver: true },
    }).call,
  ).toMatch(/walk-off.*Owls/i);
});

it("names the lead runner in scoring position in the last half without implying a hit", () => {
  function bases(changes: Partial<SimulationEvent["before"]> = {}) {
    const event = pitch();
    const before: typeof event.before = {
      ...event.before,
      inning: 9,
      atBat: 1,
      score: [2, 2],
      outs: 2,
      pitchKey: 226,
      lineupOrder: [["a"], ["d", "r", "t"]],
      playerOverrides: [
        {},
        {
          d: { nickname: "Victor Alvarez" },
          r: { nickname: "Lance Kim" },
          t: { nickname: "Lee Hunt" },
        },
      ],
      outLog: [{ team: 1, batterNum: 1, playerId: "d" }],
      baseLayout: [1, 1, 0],
      baseRunnerIds: ["t", "r", null],
      ...changes,
    };
    return radio({ ...event, before, after: { ...before, balls: 1, pitchKey: 227 } }).analysis;
  }
  expect(bases()).toBe("Lance Kim is the winning run at second.");
  expect(bases({ inning: 11, baseLayout: [0, 1, 1], baseRunnerIds: [null, "r", "t"] })).toBe(
    "Lee Hunt is the winning run at third.",
  );
  for (const change of [
    { inning: 8 },
    { atBat: 0 },
    { outs: 1 },
    { score: [4, 2] },
    { baseLayout: [1, 0, 0] },
    { baseLayout: [1, 1, 1], baseRunnerIds: ["t", "r", null] },
  ] as Partial<SimulationEvent["before"]>[])
    expect(bases(change) ?? "").not.toContain("winning run");
});

it("expands spoken name suffixes while retaining accents in the official names", () => {
  const event = pitch();
  const playerOverrides = [
    { a: { nickname: "José Peña, Jr." } },
    { p: { nickname: "A. O’Neil III" } },
  ] as typeof event.before.playerOverrides;
  event.before.playerOverrides = playerOverrides;
  expect(radio(event).analysis).toMatch(/A\. O’Neil the Third.*José Peña Junior/);
  expect(playerOverrides[0].a.nickname).toBe("José Peña, Jr.");
});

it("identifies both clubs and each pitcher on the opening radio counts", () => {
  const first = pitch();
  expect(radio(first).analysis).toMatch(/Pilots at Owls.*Joe Kind.*Anna Reyes/);
  const home: SimulationEvent["before"] = {
    ...first.before,
    atBat: 1,
    pitchKey: 13,
    rosterPitchers: [["v"], ["p"]],
    playerOverrides: [{ v: { nickname: "Gabe Cook" } }, { d: { nickname: "Duke West" } }],
  };
  expect(
    radio({ ...first, before: home, after: { ...home, pitchKey: 14, balls: 1 } }).analysis,
  ).toMatch(/Gabe Cook.*Pilots.*Duke West/);
  first.before.teamLabels = ["ct_east", "Unknown Team"];
  expect(radio(first).analysis).not.toMatch(/ct_east|Unknown Team|visitors at/i);
});

it.each(["line", "pop", "fly", "deep"] as const)(
  "names the hitter on a first-pitch %s out before the radio sign-off",
  (contact) => {
    const first = pitch();
    const before: SimulationEvent["before"] = {
      ...first.before,
      pitchKey: 198,
      inning: 8,
      outs: 2,
      score: [2, 1],
    };
    const play: SimulationEvent = {
      ...first,
      before,
      after: { ...before, pitchKey: 199, atBat: 1, outs: 0 },
      outcome: { kind: "flyout", contact },
    };
    const plan = buildCommentary([play], { speed: 700, style: "radio", recorded: true })!;
    expect(plan.call).toContain("Anna Reyes");
    expect(plan.analysis).toMatch(/Middle of the eighth.*Pilots.*two to one/);
    expect(plan.exchangeMs).toBeUndefined();
  },
);

it("varies short first-pitch groundouts without losing the name or the outs on radio", () => {
  const first = pitch();
  const calls = new Set<string>();
  for (const pitchKey of [155, 156, 157]) {
    const before: SimulationEvent["before"] = { ...first.before, pitchKey, outs: 1, inning: 6 };
    const plan = radio({
      ...first,
      before,
      after: { ...before, pitchKey: pitchKey + 1, outs: 2 },
      outcome: { kind: "groundout", forceBase: 1, contact: "ground" },
    });
    calls.add(plan.call);
    expect(plan.analysis).toContain("Two away");
  }
  expect(calls).toEqual(new Set(["Anna Reyes grounds out.", "Groundout for Anna Reyes."]));
});

it("keeps a Classic strike-three take for a late installed voice without losing radio detail", () => {
  const first = pitch();
  const before: SimulationEvent["before"] = {
    ...first.before,
    pitchKey: 161,
    inning: 7,
    balls: 1,
    strikes: 2,
    score: [2, 0],
  };
  const play: SimulationEvent = {
    ...first,
    before,
    after: { ...before, pitchKey: 162, balls: 0, strikes: 0, outs: 1 },
    outcome: { kind: "strikeout", swung: true, pitchType: "fastball" },
  };
  const options = { speed: 700, style: "radio", recorded: true } as const;
  const original = buildCommentary([play], options)!;
  expect(original.recordings).toBeUndefined();
  const uninstall = installNeuralRenderer(async () => {
    throw new Error("Planning must not start playback or synthesis");
  });
  try {
    const plan = buildCommentary([play], options)!;
    expect(plan).toEqual({ ...original, recordings: { call: "swing" } });
    expect(buildCommentary([play], { ...options, speed: 6500 })?.recordings).toBeUndefined();
  } finally {
    uninstall();
  }
});

it("reserves a short recorded strike three when a cold voice would crowd out the inning", () => {
  const first = pitch();
  const before: SimulationEvent["before"] = { ...first.before, pitchKey: 12, outs: 2, strikes: 2 };
  const play: SimulationEvent = {
    ...first,
    before,
    after: { ...before, pitchKey: 13, atBat: 1, outs: 0, strikes: 0 },
    outcome: { kind: "strikeout", swung: true },
  };
  const options = { speed: 700, style: "radio", recorded: true } as const;
  const live = buildCommentary([play], options)!;
  expect(live.recordings).toEqual({ call: "swing" });
  expect(live.analysis).toBe("Middle of the first. No score.");
  expect(buildCommentary([play], { ...options, recorded: false })?.recordings).toBeUndefined();
  const fly = buildCommentary(
    [{ ...play, before: { ...before, strikes: 0 }, outcome: { kind: "flyout", contact: "pop" } }],
    options,
  );
  expect(fly?.call).toMatch(/Anna Reyes pops out/);
  expect(fly?.recordings).toBeUndefined();
});

it("keeps the inning in the audible strikeout handoff and counts every stranded runner", () => {
  const first = pitch();
  const before: SimulationEvent["before"] = {
    ...first.before,
    pitchKey: 119,
    inning: 5,
    outs: 2,
    strikes: 2,
    baseLayout: [1, 1, 1],
    score: [2, 0],
  };
  const play: SimulationEvent = {
    ...first,
    before,
    after: { ...before, pitchKey: 120, atBat: 1, outs: 0, strikes: 0, baseLayout: [0, 0, 0] },
    outcome: { kind: "strikeout", swung: false },
  };
  const radioPlan = buildCommentary([play], { speed: 700, style: "radio", recorded: true })!;
  expect(radioPlan.recordings).toMatchObject({
    call: "caughtBig",
    detail: "Middle of the fifth. Three left on.",
  });
  const field = buildCommentary([play], {
    speed: 6500,
    style: "radio",
    recorded: true,
    directedBreak: true,
  })!;
  expect(field.recordings?.detail).toMatch(/bases loaded/i);
  expect(field.recordings?.detail).not.toMatch(/middle of/i);
});
