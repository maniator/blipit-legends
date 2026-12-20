import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { expect, it } from "vitest";

import { installNeuralRenderer } from "./neural";
import { buildCommentary } from "./plan";

const state = createFreshGameState(["ct_away", "ct_home"], ["Pines", "Bears"]);
state.lineupOrder = [["a", "r"], ["c"]];
state.playerOverrides = [
  { a: { nickname: "Bea Ford" }, r: { nickname: "Lee Hunt" } },
  { c: { nickname: "Jo Hill" } },
];
const studio = { speed: 6500, recorded: true };
function call(
  outcome: SimulationOutcome,
  initial: Partial<typeof state>,
  result: Partial<typeof state>,
  options = {},
) {
  const before = { ...state, ...initial };
  const after = { ...before, ...result, pitchKey: before.pitchKey + 1 };
  return buildCommentary([{ before, after, outcome, sequence: 1 }], { ...studio, ...options })!;
}
it("lets a Classic radio final-out reaction and the spoken score finish before the watchdog", () => {
  const grounder = { kind: "groundout", contact: "ground" } as const;
  const last = { inning: 9, atBat: 1 as const, outs: 2, score: [2, 1] as [number, number] };
  const options = { speed: 700, style: "radio" };
  const final = call(grounder, last, { gameOver: true }, options);
  expect(final.recordings?.call).toBe("finalOut");
  expect(final.recordings?.detail).toMatch(/Pines.*two to one/i);
  // A recorded clip, voice startup and a native score line exceeded 7.6 s.
  expect(final.exchangeMs).toBeGreaterThanOrEqual(12000);
  expect(final.exchangeMs).toBeLessThanOrEqual(15000);
  const ordinary = call(grounder, { ...last, outs: 1 }, { outs: 2 }, options);
  expect(ordinary.exchangeMs).toBeUndefined();
});

it.each([
  [1, "solo shot", "Pines, four to three", "lateSolo"],
  [2, "two-run homer", "We're tied at three", "lateTwoRun"],
  [3, "three-run homer", "Pines, four to three", "lateThreeRun"],
] as const)(
  "a paced %i-run rally names the hitter even without an installed voice",
  (runs, swing, score, clip) => {
    const hr = { kind: "home-run", contact: "deep" } as const;
    const away = runs === 1 ? 3 : 1;
    const before: Partial<typeof state> = {
      inning: 9,
      score: [away, 3],
      baseLayout: [runs > 1 ? 1 : 0, runs > 2 ? 1 : 0, 0],
    };
    const after: Partial<typeof state> = { score: [away + runs, 3], baseLayout: [0, 0, 0] };
    for (const style of ["tv", "radio"]) {
      const options = { style, directedBreak: true };
      const paced = call(hr, before, after, options);
      expect(paced.recordings).toMatchObject({
        call: "bigHomer",
        detail: `A ${swing} for Bea Ford. ${score}.`,
      });
      expect(paced.exchangeMs).toBeGreaterThanOrEqual(9500);
      const offline = call(hr, before, after, { ...options, noDeviceVoices: true });
      expect(offline.recordings?.call).toBe(clip);
      const classic = call(hr, before, after, { ...options, speed: 700 });
      expect(classic.exchangeMs).toBeUndefined();
    }
  },
);

it.each(["tv", "radio"])(
  "keeps the whole paced homer on the open %s mic without a voice bank",
  (style) => {
    const hr = { kind: "home-run", contact: "deep" } as const;
    const before: Partial<typeof state> = { inning: 9, score: [1, 3], baseLayout: [1, 0, 0] };
    const options = { style, directedBreak: true, recorded: false };
    const tie = call(hr, before, { score: [3, 3] }, { ...options, analystMuted: true });
    expect(tie.call).toMatch(/(?=.*Bea Ford)(?=.*two-run homer).*tied at three/i);
    expect(tie.call.match(/tied at three/gi)).toHaveLength(1);
    expect(tie.exchangeMs).toBeGreaterThanOrEqual(9500);
    expect(tie.analysis).toBeUndefined();
    const win = call(
      hr,
      { ...before, atBat: 1, score: [3, 2] },
      { score: [3, 4], gameOver: true },
      { ...options, leadMuted: true },
    );
    expect(win.analysis).toMatch(/(?=.*Jo Hill)(?=.*two-run homer).*Bears.*four to three/i);
    expect(win.analysis?.match(/four to three/gi)).toHaveLength(1);
    expect(win.exchangeMs).toBeGreaterThanOrEqual(15000);
  },
);

it("leaves room after a walk-off and gives the actual batter, result, team and score to the next voice", () => {
  const single = { kind: "single", contact: "ground" } as const;
  const late = { inning: 10, atBat: 1 as const, score: [2, 2] as [number, number] };
  const plan = call(single, late, { score: [2, 3], gameOver: true }, { style: "radio" });
  expect(plan.recordings?.call).toBe("walkOff");
  expect(plan.recordings?.detail).toMatch(/single for Jo Hill.*Bears.*three to two/i);
  expect(plan.handoffMs).toBeGreaterThan(700);
  expect(plan.delayMs).toBeGreaterThan(1000);
  expect(call(single, late, { score: [2, 3] }).recordings?.call).toBe("leadChange");
  expect(call(single, { inning: 8, score: [2, 3] }, { score: [3, 3] }).recordings?.call).toBe(
    "tieGame",
  );
});

it.each(["tv", "radio"])(
  "keeps the local %s booth on the decisive swing without system voices",
  (style) => {
    const hr = { kind: "home-run", contact: "deep" } as const;
    const top = {
      inning: 9,
      score: [1, 3] as [number, number],
      baseLayout: [1, 0, 0] as [1, 0, 0],
    };
    const options = { style, noDeviceVoices: true, directedBreak: true };
    const uninstall = installNeuralRenderer(async () => {
      throw new Error("Planning must not start the worker");
    });
    try {
      const tie = call(hr, top, { score: [3, 3] }, options);
      expect(tie.recordings).toMatchObject({
        call: "bigHomer",
        detail: expect.stringMatching(/two-run homer.*Bea Ford.*tied at three/i),
        analysis: "tied",
      });
      expect(tie.exchangeMs).toBeGreaterThanOrEqual(9500);
      const lead = call(
        hr,
        { ...top, inning: 11, baseLayout: [1, 1, 0] },
        { score: [4, 3] },
        options,
      );
      expect(lead.recordings).toMatchObject({
        call: "bigHomer",
        detail: expect.stringMatching(/three-run homer.*Bea Ford.*Pines.*four to three/i),
        analysis: "newLead",
      });
      const single = call(
        { kind: "single", contact: "ground" },
        { inning: 9, atBat: 1, baseLayout: [0, 1, 0], score: [2, 2] },
        { score: [2, 3], gameOver: true },
        options,
      );
      expect(single.recordings).toMatchObject({
        call: "walkOff",
        detail: expect.stringMatching(/single for Jo Hill.*Bears.*three to two/i),
      });
      expect(single.handoffMs).toBeGreaterThan(700);
    } finally {
      uninstall();
    }
    // The same game can continue with just the recorded count if synthesis stops.
    expect(call(hr, top, { score: [3, 3] }, options).recordings?.call).toBe("lateTwoRun");
  },
);

it.each([
  [1, "solo"],
  [2, "two-run"],
  [3, "three-run"],
  [4, "grand slam"],
] as const)("names the hitter, %i-run walk-off swing and final score together", (runs, phrase) => {
  const win = call(
    { kind: "home-run", contact: "deep" },
    {
      inning: 9,
      atBat: 1,
      score: [2, 2],
      baseLayout: [runs > 1 ? 1 : 0, runs > 2 ? 1 : 0, runs > 3 ? 1 : 0],
    },
    { gameOver: true, score: [2, 2 + runs] },
    { directedBreak: true },
  );
  expect(win.recordings?.call).toBe("walkOffHomer");
  expect(win.recordings?.detail).toContain(phrase);
  expect(win.recordings?.detail).toMatch(/Jo Hill.*Bears.*to two/i);
  expect(win.recordings?.detail).toContain(["", "three", "four", "five", "six"][runs]);
  expect(win.exchangeMs).toBeGreaterThanOrEqual(9500);
});
it("distinguishes a payoff pitch taken, a swinging strikeout, and a routine early out", () => {
  const k = { kind: "strikeout", swung: false } as const;
  const plan = call(k, { balls: 3, strikes: 2 }, { outs: 1 });
  expect(plan.recordings).toMatchObject({
    call: "caughtBig",
    detail: expect.stringMatching(/Bea Ford.*full count/),
  });
  expect(plan.energy).toBe("excited");
  expect(call({ ...k, swung: true }, { inning: 8 }, { outs: 1 }).recordings?.call).toBe(
    "swingingBig",
  );
  expect(call(k, { inning: 2 }, { outs: 1 }).energy).toBe("normal");
  expect(call(k, { inning: 8, score: [2, 9] }, { outs: 1 }).recordings?.call).not.toBe("caughtBig");
});

it("lets a live TV catch finish the flight call without describing the drive twice", () => {
  const fly = { kind: "flyout", contact: "deep" } as const;
  const tv = call(fly, {}, { outs: 1 }, { directedBreak: true });
  expect(tv.call).toMatch(/caught|catch/i);
  expect(tv.call).not.toMatch(/deep/i);
  expect(call(fly, {}, { outs: 1 }, { directedBreak: true, style: "radio" }).call).toMatch(
    /deep fly/i,
  );
  expect(call(fly, {}, { outs: 1 }, { speed: 700 }).call).toMatch(/deep fly/i);
});
it("supports a safe and a caught runner at third, even when the order changes after the play", () => {
  const situation = {
    inning: 8,
    atBat: 0 as const,
    score: [0, 1] as [number, number],
    baseRunnerIds: [null, "r", null] as [null, string, null],
  };
  const steal = call({ kind: "steal", targetBase: 3 }, situation, {
    baseRunnerIds: [null, null, "r"],
  });
  const out = call({ kind: "caught-stealing", targetBase: 3 }, situation, { outs: 1 });
  expect(steal.recordings).toEqual({
    call: "stealSafe",
    detail: "Lee Hunt is at third with the tying run.",
  });
  expect(out.recordings).toEqual({
    call: "caughtStealing",
    detail: "Lee Hunt is caught trying for third.",
  });
  expect(out.delayMs).toBeGreaterThan(steal.delayMs);
  const behindAnother = call(
    { kind: "steal", targetBase: 2 },
    { ...situation, baseLayout: [1, 0, 1], baseRunnerIds: ["r", null, "a"] },
    { baseLayout: [0, 1, 1], baseRunnerIds: [null, "r", "a"] },
  );
  expect(behindAnother.recordings?.detail).toContain("go-ahead run");
});
it("uses the trot for the full name, run count and score only with a paced 3D reveal", () => {
  const hr = { kind: "home-run", contact: "deep" } as const;
  const before: Partial<typeof state> = { baseLayout: [0, 1, 1] };
  const after = { score: [3, 0] as [number, number] };
  const paced = call(hr, before, after, { directedBreak: true });
  expect(paced.recordings?.detail).toBe("A three-run homer for Bea Ford. Pines, three to nothing.");
  expect(paced.exchangeMs).toBeGreaterThanOrEqual(9500);
  for (const speed of [150, 700, 1200, 2200])
    expect(call(hr, before, after, { speed, directedBreak: true }).exchangeMs).toBeUndefined();
  expect(call(hr, before, after).exchangeMs).toBeUndefined();
  const behind = call(hr, { ...before, score: [0, 4] }, { score: [3, 4] }, { directedBreak: true });
  expect(behind.recordings?.detail).toContain("Bears on top, four to three.");
  expect(call(hr, { ...before, score: [0, 3] }, { score: [3, 3] }).recordings?.detail).toContain(
    "tied at three",
  );
});

it("orders homer calls by the score and never describes an unearned win or a grand slam", () => {
  const hr = { kind: "home-run", contact: "deep" } as const;
  const lead = call(hr, { inning: 7, score: [1, 2] }, { score: [3, 2] });
  expect(lead.recordings).toMatchObject({
    call: "bigHomer",
    detail: expect.stringMatching(/two-run homer for Bea Ford.*three to two/i),
  });
  const slam = call(hr, { inning: 9, baseLayout: [1, 1, 1], score: [2, 5] }, { score: [6, 5] });
  expect(slam.recordings?.call).toBe("grandSlam");
  const other = call(hr, { inning: 9, score: [2, 5] }, { score: [3, 5] });
  expect(other.recordings?.detail).not.toMatch(/grand slam|win it|take the lead/i);
  expect(call(hr, {}, { score: [1, 0] }, { speed: 150 }).recordings).toBeUndefined();
});
