import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";
import { describe, expect, it } from "vitest";

import { buildCommentary } from "./plan";
import { BOOTH_CLIPS } from "./voiceIndex";

const state = createFreshGameState(["away", "home"]);
const event = (
  outcome: SimulationOutcome,
  after: Partial<typeof state> = {},
  before: Partial<typeof state> = {},
): SimulationEvent => ({
  outcome,
  before: { ...state, ...before },
  after: { ...state, ...before, pitchKey: 9, ...after },
  sequence: 9,
});
const studio = { speed: 700, recorded: true };
const plan = (result: SimulationEvent) => buildCommentary([result], studio);
const hit: SimulationOutcome = { kind: "single", contact: "line" };
const scoring = { score: [1, 0] as [number, number] };

describe("studio exchanges", () => {
  it("pairs a full-count pitch with the analyst's actual baserunning situation", () => {
    const pitch = { kind: "ball", pitchType: "fastball", swung: false } as const;
    const loaded = event(pitch, { balls: 3 }, { balls: 2, strikes: 2, baseLayout: [1, 1, 1] });
    expect(plan(loaded)?.recordings).toEqual({ call: "full", analysis: "loaded" });
    loaded.after.baseLayout = [1, 0, 0];
    loaded.after.outs = 2;
    expect(plan(loaded)?.recordings?.analysis).toBe("moving");
    loaded.after.outs = 1;
    expect(plan(loaded)?.recordings?.analysis).toBeUndefined();
  });
  it("only uses lead-off copy on the first plate appearance of this half", () => {
    const result = event(hit, { baseLayout: [1, 0, 0] });
    expect(plan(result)?.recordings?.analysis).toBe("leading");
    result.before.playLog = [
      {
        inning: state.inning,
        half: state.atBat,
        team: state.atBat,
        batterNum: 1,
        playerId: "previous",
        event: Hit.Homerun,
        runs: 1,
      },
    ];
    expect(plan(result)?.recordings?.analysis).not.toBe("leading");
  });
  it("varies the call by runs scored and retains numerical scores late", () => {
    const slam = event(
      { kind: "home-run", contact: "deep" },
      { score: [4, 3] },
      { score: [0, 3], baseLayout: [1, 1, 1], teamLabels: ["Rooks", "Pines"] },
    );
    expect(plan(slam)?.recordings).toEqual({
      call: "grandSlam",
      detail: "That puts Rooks in the lead, four to three.",
    });
    slam.before.inning = slam.after.inning = 8;
    expect(plan(slam)?.recordings).toEqual({
      call: "grandSlam",
      detail: "That puts Rooks in the lead, four to three.",
    });
    expect(plan(slam)?.analysis).toMatch(/four to three/i);
    const finish = event(hit, { ...scoring, gameOver: true });
    expect(plan(finish)?.recordings).toBeUndefined();
  });
  it("keeps device detail on radio, fast, management and explicit bunts", () => {
    const single = event(hit);
    expect(buildCommentary([single], { ...studio, style: "radio" })?.recordings).toBeUndefined();
    expect(buildCommentary([single], { ...studio, speed: 150 })?.recordings).toBeUndefined();
    expect(buildCommentary([single], { speed: 700 })?.recordings).toBeUndefined();
    expect(plan(event({ kind: "walk", intentional: true }))?.recordings).toBeUndefined();
    expect(
      plan(event({ kind: "single", contact: "ground", bunt: true }))?.recordings,
    ).toBeUndefined();
  });
  it("leaves decoder padding between takes and fits two turns in the gate", () => {
    const takes = Object.values(BOOTH_CLIPS);
    for (let i = 1; i < takes.length; i++)
      expect(takes[i][0]).toBeGreaterThan(takes[i - 1][0] + takes[i - 1][1] + 0.1);
    const color = BOOTH_CLIPS.loaded[0];
    const longest = (isColor: boolean) =>
      Math.max(
        ...takes.filter(([start]) => start >= color === isColor).map(([, length]) => length),
      );
    expect(longest(false) + 0.4 + longest(true)).toBeLessThan(7.6);
  });
});
