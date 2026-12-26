import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { playNewEngineGame } from "@test/helpers/newEngineBroadcast";

import { outOnFly } from "../booth/writer/advances";
import { RUNNER_OUT_ON_FLY } from "../booth/writer/phrases/advances";
import { buildPlayScript } from "../timeline/buildScript";
import type { PlayScript } from "../timeline/playScript";
import { significanceOf } from "../timeline/significance";
import { isRunOnCatch, isTagUp, isThrownOutTagging, leadOnCatch } from "../timeline/tagUps";

/** Gumlark, 2026-12-23: "on tag ups after a fly out doesn't sound as exciting as it should be" */

interface Race {
  event: PitchEvent;
  script: PlayScript;
}

/** Enough games for each kind of play that the tests below look at. */
const WANTED: ((event: PitchEvent) => boolean)[] = [
  (event) => event.runs === 0 && isTagUp(event),
  (event) => event.runs > 0 && event.battingTeam === 0,
  (event) => event.runs > 0 && event.battingTeam === 1,
  isThrownOutTagging,
];
const MOST_GAMES = 60;

const races: Race[] = [];
beforeAll(async () => {
  const missing = () => WANTED.some((kind) => races.filter(({ event }) => kind(event)).length < 2);
  for (let seed = 1; missing() && seed <= MOST_GAMES; seed++)
    for (const event of await playNewEngineGame(seed))
      if (event.kind === "pitch" && isRunOnCatch(event))
        races.push({ event, script: buildPlayScript(event, { stage: null, pacing: "realistic" }) });
}, 300_000);

const made = () => races.filter(({ event }) => event.outs === 1);

it("happens in the games that the tests look at", () => {
  for (const kind of WANTED) expect(races.some(({ event }) => kind(event))).toBe(true);
});

describe("a runner who goes on a catch", () => {
  it("has the crowd cheer for his side when he makes it, not for the side that got the out", () => {
    for (const { event, script } of made()) {
      const answer = script.cues.find((cue) => cue.kind === "crowd" && cue.t >= script.revealAt);
      expect(answer).toMatchObject({ favors: event.battingTeam });
      expect(answer).not.toMatchObject({ reaction: "applause" });
    }
  });

  it("has the organ play for a run of the home side on a fly ball, never for the visitors'", () => {
    const scored = races.filter(({ event }) => event.runs > 0 && !event.endsGame);
    for (const { event, script } of scored)
      expect(script.cues.some((cue) => cue.kind === "organ" && cue.piece === "run")).toBe(
        event.battingTeam === 1,
      );
  });

  it("is more than a routine out", () => {
    for (const { event } of races) expect(significanceOf(event)).toBeGreaterThanOrEqual(0.3);
  });

  it("is called as he leaves, with the crowd on its feet long before he gets there", () => {
    for (const { script } of races) {
      const early = script.cues.filter(({ t }) => t < script.revealAt - 1.5);
      expect(early.some((cue) => cue.kind === "booth" && cue.beat === "caught")).toBe(true);
      expect(
        early.some((cue) => cue.kind === "crowd" && cue.reaction === "anticipate" && cue.t > script.highlight[0]), // prettier-ignore
      ).toBe(true);
    }
  });

  it("is in the picture from soon after the catch", () => {
    for (const { event, script } of races) {
      const subject = `runner_${(leadOnCatch(event) ?? 0) + 1}`;
      const shot = script.shots.find((look) => look.kind === "runner" && look.subject === subject);
      expect(shot).toBeDefined();
      expect(shot!.t).toBeLessThan(script.revealAt - 1.5);
    }
  });

  it("is never said to have been doubled off when the throw beat him to the next base", () => {
    const thrownOut = races.filter(({ event }) => isThrownOutTagging(event));
    for (const { event } of thrownOut) expect(outOnFly(event)).toBe(RUNNER_OUT_ON_FLY.tagging);
  });
});
