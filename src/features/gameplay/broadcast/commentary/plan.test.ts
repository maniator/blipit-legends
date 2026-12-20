import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { createPitcherLogEntry } from "@feat/gameplay/context/pitcherLog";
import type { SimulationEvent, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";
import { getRngState } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import { broadcastElapsedAtProgress } from "../model/play";
import { buildCommentary } from "./plan";

const game = createFreshGameState(["ct_x", "ct_y"], ["Owls", "Foxes"]);
game.lineupOrder = [["a", "b"], ["c"]];
game.rosterPitchers = [["aa"], ["bb"]];
game.playerOverrides = [
  { a: { nickname: "Belle Lee" }, b: { nickname: "Alex Ray" } },
  { c: { nickname: "Sara Young" }, bb: { nickname: "Joe May" } },
];

function play(
  outcome: SimulationOutcome,
  after: Partial<typeof game> = {},
  before: Partial<typeof game> = {},
): SimulationEvent {
  const initial = { ...game, ...before };
  return { outcome, before: initial, after: { ...initial, pitchKey: 9, ...after }, sequence: 9 };
}

const report = (event: SimulationEvent, speed = 700) => buildCommentary([event], { speed })!;
const hit: SimulationOutcome = { kind: "single", contact: "line" };

describe("broadcast copy from committed events", () => {
  it("calls the original batter, not the next slot, without any random draws or writes", () => {
    const event = play(hit, { batterIndex: [1, 0], baseLayout: [1, 0, 0] });
    const snapshot = structuredClone(event);
    const rng = getRngState();
    const result = report(event);
    expect(result.call).toContain("Belle Lee");
    expect(result.call).not.toContain("Alex Ray");
    expect(report(event)).toEqual(result);
    expect(event).toEqual(snapshot);
    expect(getRngState()).toEqual(rng);
  });

  it("distinguishes a grand slam, a new lead and a tie using score changes", () => {
    const slam = report(
      play(
        { kind: "home-run", contact: "deep" },
        { score: [5, 3] },
        { score: [1, 3], baseLayout: [1, 1, 1] },
      ),
    );
    expect(slam.call).toMatch(/grand slam/i);
    expect(slam.analysis).toMatch(/Owls.*lead.*five to three/i);
    expect(slam.energy).toBe("excited");
    expect(report(play(hit, { score: [2, 2] }, { score: [1, 2] })).analysis).toMatch(/tied.*two/i);
  });

  it("preserves the winner and score at Fast and never invents a walk-off after a top-half finish", () => {
    const walkoff = play(
      { kind: "walk", intentional: false },
      { score: [2, 3], gameOver: true },
      { atBat: 1, inning: 10, score: [2, 2], baseLayout: [1, 1, 1] },
    );
    expect(report(walkoff, 150).call).toMatch(/walk.off.*Foxes.*three to two/i);
    const finish = play(
      { kind: "flyout", contact: "fly" },
      { atBat: 1, gameOver: true, outs: 0 },
      { inning: 9, outs: 2, score: [0, 1] },
    );
    expect(report(finish).call).toMatch(/win for Foxes, one to nothing/i);
    expect(report(finish).call).not.toMatch(/walk.off/i);
  });

  it("recognizes an automatic runner only after a real extra-inning transition", () => {
    const event = play(
      { kind: "double-play", contact: "ground" },
      { inning: 10, atBat: 0, baseLayout: [0, 1, 0], outs: 0 },
      { inning: 9, atBat: 1, outs: 1 },
    );
    expect(report(event).analysis).toMatch(/tenth.*runner.*second/i);
    expect(
      report(play({ kind: "flyout", contact: "line" }, { atBat: 1 }, { outs: 2 })).analysis,
    ).toMatch(/first/i);
  });

  it("only counts actual hits by this player and team, excluding walks and similar IDs", () => {
    const entry = {
      inning: 1,
      half: 0,
      team: 0,
      batterNum: 1,
      playerId: "a",
      runs: 0,
      event: Hit.Single,
    } as const;
    const event = play(hit, {
      playLog: [
        entry,
        { ...entry, team: 1 },
        { ...entry, event: Hit.Walk },
        { ...entry, playerId: "b" },
        entry,
      ],
    });
    expect(report(event).analysis).toMatch(/second hit|two hits/i);
  });

  it("ties strikeout totals to the defensive pitcher before the side changes", () => {
    const entry = { ...createPitcherLogEntry(1, "bb", game), strikeoutsRecorded: 5 };
    const event = play(
      { kind: "strikeout", swung: false },
      { pitcherGameLog: [[], [entry]], outs: 1 },
    );
    expect(report(event).call).toMatch(/looking|called/i);
    expect(report(event).analysis).toMatch(/Joe May.*five|five.*Joe May/i);
  });

  it("gives the count and pressure with two outs and the bases full", () => {
    const event = play(
      { kind: "ball", swung: false, pitchType: "slider" },
      { balls: 3 },
      { balls: 2, strikes: 2, outs: 2, baseLayout: [1, 1, 1] },
    );
    expect(report(event).call).toMatch(/full|three and two/i);
    expect(report(event).analysis).toMatch(/loaded|walk.*run/i);
  });

  it("leaves space on routine pitches and cuts between-pitch analysis at high speeds", () => {
    const repeated = Array.from({ length: 20 }, (_, pitchKey) =>
      report(play({ kind: "foul", swung: true }, { pitchKey }, { strikes: 2 })),
    );
    expect(repeated).toContain(null);
    expect(new Set(repeated.filter(Boolean).map((p) => p.call)).size).toBeGreaterThan(2);
    expect(report(play(hit), 0)).toBeNull();
    expect(report(play({ kind: "called-strike", swung: false }, { strikes: 1 }), 150)).toBeNull();
    expect(report(play(hit, { score: [1, 0] }), 150).analysis).toBeUndefined();
  });

  it("keeps a real pitching change alongside a pitch batched in the same commit", () => {
    const change = play(
      {
        kind: "substitution",
        substitution: "pitcher",
        team: 1,
        playerInId: "bb",
        playerOutId: "old",
      },
      { pitchKey: 0 },
    );
    const pitch = play({ kind: "called-strike", swung: false }, { strikes: 1 });
    const plan = buildCommentary([change, pitch], { speed: 700 })!;
    expect(plan.call).toMatch(/Joe May.*strike/i);
  });
});

it.each(["fielder-choice", "groundout"] as const)(
  "holds the %s call until the runner reaches third in 3D",
  (kind) => {
    const event = play(
      { kind, contact: "ground", forceBase: kind === "groundout" ? 1 : 2 },
      { outs: 1, baseLayout: kind === "groundout" ? [0, 1, 1] : [1, 0, 1] },
      { baseLayout: [1, 1, 0] },
    );
    const at = Math.round(broadcastElapsedAtProgress(6500, event.outcome, 0.98));
    expect(report(event, 6500).delayMs).toBe(at);
  },
);
