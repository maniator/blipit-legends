import type { BoothBeat } from "@blipit/scene3d/timeline/types";
import { repositoryPath } from "@blipit/testing/paths";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { ClipLibrary } from "../recorded/library";
import { createClipLibrary } from "../recorded/library";
import { makeNamedMatchup } from "../testing/transcript";
import type { CommentaryStyle } from "../types";
import { createCommentaryWriter } from "./index";
import { FIRST_OUT, SECOND_OUT } from "./phrases/outs";
import { estimateSeconds } from "./words";

const initial = makeNamedMatchup(4);
const sample = playGame(4, initial).events.find(
  (event): event is PitchEvent => event.kind === "pitch" && event.result === "ground_out",
)!;

let library: ClipLibrary;
beforeAll(async () => {
  const list = readFileSync(`${repositoryPath("public/broadcast/booth")}/manifest.json`);
  vi.stubGlobal("fetch", async () => new Response(list));
  library = createClipLibrary("/");
  await library.ready();
});
afterAll(() => void vi.unstubAllGlobals());

const before: PitchEvent["before"] = { ...sample.before, outs: 0, baseLayout: [1, 0, 0] };
const base: PitchEvent = {
  ...sample,
  contact: "hard_grounder",
  before,
  runs: 0,
  endsHalf: false,
  endsGame: false,
};
const ended = (event: Partial<PitchEvent> & Pick<PitchEvent, "outs">): PitchEvent => ({
  ...base,
  ...event,
  after: { ...before, outs: event.outs },
});
const runner = { playerId: null, from: 0, to: "out", outAt: 1 } as const;
const twoOuts = ended({
  result: "double_play",
  outs: 2,
  moves: [runner, { playerId: sample.batterId, from: "batter", to: "out", outAt: 0 }],
});
const oneOut = ended({
  result: "fielders_choice",
  outs: 1,
  moves: [runner, { playerId: sample.batterId, from: "batter", to: 0 }],
});

const SECONDS: Partial<Record<BoothBeat, number>> = { first_out: 1.4, second_out: 0.8, result: 5 };
const booth = (game: string, style: CommentaryStyle, recordings?: ClipLibrary) => {
  const writer = createCommentaryWriter(undefined, recordings);
  writer.reset({ ...initial, gameInstanceId: game });
  return (beat: BoothBeat, event: PitchEvent) =>
    writer
      .write({
        beat,
        event,
        presented: beat === "result" ? event.after : event.before,
        available: SECONDS[beat] ?? 3,
        style,
        significance: 0.5,
        ball: {
          toward: "left",
          fielder: "SS",
          great:
            beat === "result" && event.outs === 2 && event.contact === "hard_grounder"
              ? "turn"
              : null,
        },
      })
      .map(({ text }) => text)
      .join(" ");
};

const GAMES = Array.from({ length: 12 }, (_, i) => `game-${i}`);
const VOICES = ["television", "radio"].flatMap((style) =>
  ["recorded", "studio"].map((voice) => ({ style: style as CommentaryStyle, voice })),
);

describe.each(VOICES)("outs called as they are made, $voice on $style", ({ style, voice }) => {
  const open = (game: string) => booth(game, style, voice === "recorded" ? library : undefined);

  it("says the same at the first out whether or not a second follows", () => {
    for (const game of GAMES) {
      const said = open(game)("first_out", twoOuts);
      expect(said).not.toBe("");
      expect(open(game)("first_out", oneOut)).toBe(said);
      expect(said).not.toMatch(/double play|\btwo\b|both|turn/i);
    }
  });

  it("calls the second out when it is made, and tells the double play once", () => {
    for (const game of GAMES) {
      const say = open(game);
      const words = [say("first_out", twoOuts), say("second_out", twoOuts), say("result", twoOuts)];
      expect(words[1]).not.toBe("");
      expect(words.join(" ")).toMatch(/double play|two|both|other one/i);
      expect(words.join(" ").match(/double play/gi)?.length ?? 0).toBeLessThan(2);
      expect(words[2]).not.toMatch(/there's one|that's one|to second for one/i);
    }
  });

  it("never speaks of two when the hitter beats the throw", () => {
    for (const game of GAMES) {
      const say = open(game);
      say("first_out", oneOut);
      const rest = say("result", oneOut);
      expect(rest).not.toBe("");
      expect(rest).not.toMatch(/double play|two outs|both/i);
      // Who was out at second has been told.
      expect(rest).not.toMatch(/they got the runner|lead runner|force/i);
    }
  });

  it("tells of both in one call when the first came too soon before the second", () => {
    for (const game of GAMES) {
      const say = open(game);
      expect(say("second_out", twoOuts)).toMatch(/^(double play|they turn two)!$/i);
      expect(say("result", twoOuts)).not.toMatch(/there's one|that's one|to second for one/i);
    }
  });

  it("tells all of it at the end when the outs came too fast to call, or the picture is at full speed", () => {
    const say = open("game-1");
    expect(say("result", twoOuts)).toMatch(/double play|turn two|two!|doubled up/i);
    expect(say("result", oneOut)).toMatch(/runner|force|out on the bases/i);
  });
});

it("is done with the ball off the bat before the first out can be made", () => {
  const contact = (outs: number) =>
    Array.from({ length: 60 }, (_, i) => {
      const event = { ...twoOuts, before: { ...before, outs } };
      return estimateSeconds(booth(`game-${i}`, "television")("contact", event));
    });
  expect(Math.max(...contact(0))).toBeLessThan(2.5);
  // With two down there is no hurry.
  expect(Math.max(...contact(2))).toBeGreaterThan(2.5);
});

it("does not count the runner when it calls the catch of a double play", () => {
  const fly = ended({
    result: "fly_out",
    contact: "deep_fly",
    outs: 2,
    moves: [
      { playerId: sample.batterId, from: "batter", to: "out" },
      { playerId: null, from: 1, to: "out", outAt: 2 },
    ],
  });
  const heard = GAMES.map((game) => {
    const say = booth(game, "television");
    const [caught, result] = [say("caught", fly), say("result", fly)];
    expect(caught).not.toMatch(/two|double/i);
    expect(result).toMatch(/runner|throw/i);
    expect(result).toMatch(/double play|two outs/i);
    expect(result).not.toMatch(/caught|catch/i);
    return caught;
  });
  expect(heard.join(" ")).toMatch(/one out/i);
});

it("tells of the runner doubled off a low liner, which is filed as a ground ball", () => {
  const liner = ended({
    result: "line_out",
    contact: "hard_grounder",
    outs: 2,
    moves: [
      { playerId: sample.batterId, from: "batter", to: "out" },
      { playerId: null, from: 0, to: "out", outAt: 0 },
    ],
  });
  for (const game of GAMES) {
    expect(booth(game, "radio")("result", liner)).toMatch(/can't get back|double off/);
    const say = booth(game, "television", library);
    expect(say("caught", liner)).not.toMatch(/two|double/i);
    expect(say("result", liner)).toMatch(/they got the runner! double play/i);
  }
});

it("has a recording for every kind of first and second out", () => {
  const sayable = (bank: string[]) =>
    bank.filter((line) => library.find("play_by_play", line.replace(/\{\w+\}/g, "")) !== null);
  expect(sayable(FIRST_OUT).length).toBeGreaterThan(1);
  expect(sayable(SECOND_OUT).length).toBeGreaterThan(1);
});
