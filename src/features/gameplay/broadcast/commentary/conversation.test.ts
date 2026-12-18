import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { afterEach, expect, it } from "vitest";

import type { Conversation } from "./conversation";
import { setActivePairing } from "./personalities";
import { buildCommentary } from "./plan";
import { BOOTH_CLIPS } from "./voiceIndex";

const game = createFreshGameState(["away", "home"]);
game.lineupOrder = [["h", "next"], ["r"]];
game.rosterPitchers = [["p"], ["op"]];
game.playerOverrides = [{ h: { nickname: "Dante Lane" } }, { op: { nickname: "Victor Cruz" } }];
const ball = { kind: "ball", swung: false } as const;
const take = { kind: "called-strike", swung: false } as const;
const event = (
  outcome: SimulationOutcome,
  before: Partial<typeof game>,
  after: Partial<typeof game>,
): SimulationEvent => {
  const state = { ...game, pitchKey: 8, ...before };
  return {
    sequence: state.pitchKey + 1,
    before: state,
    after: { ...state, ...after, pitchKey: state.pitchKey + 1 },
    outcome,
  };
};
const ask = event(ball, { balls: 2 }, { balls: 3 });
const next = event(take, ask.after, { strikes: 1 });
const settings = (conversation: Conversation) => ({ conversation, recorded: true, speed: 6500 });
afterEach(() => setActivePairing("classic"));

it("remembers a tactical prediction only after the reply was heard, and only for this matchup", () => {
  const memory: Conversation = {};
  const first = buildCommentary([ask], settings(memory))!;
  expect(first.call).toMatch(/green light/);
  expect(first.analysis).toMatch(/take it/);
  expect(first.recordings).toMatchObject({ call: "ball30", prompt: "chance", analysis: "green" });
  expect(memory).toEqual({});
  expect(buildCommentary([next], settings(memory))?.analysis ?? "").not.toContain("patience");
  first.afterReply?.();
  expect(buildCommentary([next], settings(memory))?.analysis).toContain("patience");
  expect(
    buildCommentary(
      [event(take, { ...ask.after, batterIndex: [1, 0] }, { strikes: 1 })],
      settings(memory),
    )?.analysis ?? "",
  ).not.toContain("patience");
  expect(
    buildCommentary([event(take, { ...ask.after, pitchKey: 12 }, { strikes: 1 })], settings(memory))
      ?.analysis ?? "",
  ).not.toContain("patience");
  setActivePairing("alternate");
  expect(buildCommentary([next], settings(memory))?.analysis ?? "").not.toContain("Grant");
  expect(buildCommentary([ask], settings({}))?.call).toContain("Dana");
});

it("revisits an earlier take only on an actual 3-0 walk against the same pitcher", () => {
  const memory: Conversation = {};
  buildCommentary([ask], settings(memory))!.afterReply?.();
  const walk = event({ kind: "walk", intentional: false }, ask.after, {
    balls: 0,
    baseLayout: [1, 0, 0],
  });
  const result = buildCommentary([walk], settings(memory))!;
  expect(result.recordings?.call).toBe("patienceBall");
  const later = event(take, { inning: 4, pitchKey: 70 }, { strikes: 1 });
  expect(buildCommentary([later], settings(memory))?.analysis ?? "").not.toMatch(/Remember/);
  result.afterReply?.();
  const follow = buildCommentary([later], settings(memory))!;
  expect(follow.analysis).toMatch(/three-oh take by Dante Lane/);
  follow.afterReply?.();
  expect(buildCommentary([later], settings(memory))?.analysis ?? "").not.toMatch(/Remember/);
});

it("keeps the question, pitch result and reply inside the audio budget and leaves leverage alone", () => {
  const traffic = event(ball, { baseLayout: [1, 1, 0] }, { balls: 1 });
  const plan = buildCommentary([traffic], settings({}))!;
  expect(plan.call).toContain("Two aboard");
  const { call, prompt, analysis } = plan.recordings!;
  const total = [call, prompt!, analysis!].reduce(
    (t, clip) => t + BOOTH_CLIPS[clip][1],
    340 / 1000,
  );
  expect(total).toBeLessThan(7.6);
  const memory: Conversation = {};
  buildCommentary([traffic], settings(memory))!.afterReply?.();
  expect(buildCommentary([ask], settings(memory))?.afterReply).toBeUndefined();
  expect(buildCommentary([ask], { ...settings({}), speed: 150 })).toBeNull();
  expect(buildCommentary([ask], { ...settings({}), explicit: true })?.afterReply).toBeUndefined();
  const full = event(take, { balls: 3, strikes: 1, inning: 9 }, { strikes: 2 });
  expect(buildCommentary([full], settings({}))?.afterReply).toBeUndefined();
});
