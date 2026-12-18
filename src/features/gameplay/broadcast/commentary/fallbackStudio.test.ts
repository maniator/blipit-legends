import { SPEED_BROADCAST_NORMAL } from "@feat/gameplay/components/GameControls/constants";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { expect, it, vi } from "vitest";

import { buildCommentary } from "./plan";

// Exercise the selection independently of when the on-demand MP3 is ready.
vi.mock("./voiceBank", () => ({ availableClip: (clip: string) => clip }));

const initial = createFreshGameState(["ct_a", "ct_b"], ["Owls", "Bears"]);
const studio = { recorded: true, speed: 700, style: "radio" as const, noDeviceVoices: true };
const ground = { kind: "groundout", contact: "ground" } as const;
const single = { kind: "single", contact: "line" } as const;
function play(
  outcome: SimulationOutcome,
  before: Partial<typeof initial>,
  after: Partial<typeof initial>,
) {
  return [
    {
      sequence: 1,
      outcome,
      before: { ...initial, ...before },
      after: { ...initial, ...before, ...after },
    },
  ];
}

it("acknowledges the inning exactly once in Classic when the device cannot read it", () => {
  for (let inning = 1; inning <= 9; inning++) {
    const top = play(ground, { inning, atBat: 0, outs: 2 }, { outs: 0, atBat: 1 });
    const bottom = play(
      ground,
      { inning, atBat: 1, outs: 2 },
      { outs: 0, atBat: 0, inning: inning + 1 },
    );
    expect(buildCommentary(top, studio)?.recordings?.follow).toBe(
      inning === 7 ? "stretch" : `middle${inning}`,
    );
    expect(buildCommentary(bottom, studio)?.recordings?.follow).toBe(
      inning === 9 ? "extras" : `end${inning}`,
    );
    expect(buildCommentary(top, { ...studio, speed: 1200 })?.recordings?.follow).toBe(
      inning === 7 ? "stretch" : `middle${inning}`,
    );
    expect(
      buildCommentary(top, { ...studio, noDeviceVoices: false })?.recordings?.follow,
    ).toBeUndefined();
  }
  const tenth = play(ground, { inning: 10, atBat: 0, outs: 2 }, { outs: 0, atBat: 1 });
  expect(buildCommentary(tenth, studio)?.recordings?.follow).toBeUndefined();
});

it("reports the tying run, a new lead and both possible winners on an unavailable device", () => {
  const tie = play(single, { inning: 7, score: [0, 1] }, { score: [1, 1] });
  expect(buildCommentary(tie, studio)?.recordings).toMatchObject({
    call: "runSingle",
    analysis: "tied",
  });
  const lead = play(single, { inning: 9, score: [1, 1] }, { score: [2, 1] });
  expect(buildCommentary(lead, studio)?.recordings).toMatchObject({
    call: "runSingle",
    analysis: "newLead",
  });
  const last = play(ground, { inning: 9, atBat: 1, outs: 2, score: [2, 1] }, { gameOver: true });
  expect(buildCommentary(last, studio)?.recordings).toMatchObject({
    call: "ground",
    follow: "awayWins",
  });
  const walkoff = play(
    single,
    { inning: 9, atBat: 1, score: [1, 1] },
    { score: [1, 2], gameOver: true },
  );
  expect(buildCommentary(walkoff, studio)?.recordings).toMatchObject({
    call: "runSingle",
    follow: "homeWins",
  });
  const two = play(single, { inning: 7, score: [0, 1] }, { score: [2, 1] });
  expect(buildCommentary(two, studio)?.recordings?.call).not.toBe("runSingle");
});

it("distinguishes intentional passes, sacrifices and force plays from generic outs", () => {
  const intended = play({ kind: "walk", intentional: true }, {}, {});
  expect(buildCommentary(intended, studio)?.recordings?.call).toBe("intentionalWalk");
  const choice = play({ kind: "fielder-choice", contact: "ground", forceBase: 2 }, {}, {});
  expect(buildCommentary(choice, studio)?.recordings?.call).toBe("force");
  const bunt = play({ ...ground, sacrificeBunt: true }, {}, {});
  expect(buildCommentary(bunt, studio)?.recordings?.call).toBe("sacrifice");
});

it("leaves 3D interludes to the actual renderer clock", () => {
  const seventh = play(ground, { inning: 7, atBat: 0, outs: 2 }, { outs: 0, atBat: 1 });
  expect(
    buildCommentary(seventh, { ...studio, speed: SPEED_BROADCAST_NORMAL })?.recordings?.follow,
  ).toBeUndefined();
});
