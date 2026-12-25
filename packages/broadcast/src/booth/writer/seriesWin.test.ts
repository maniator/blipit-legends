import type { SeriesStakes } from "@blipit/league";
import { repositoryPath } from "@blipit/testing/paths";
import type { PlayEvent } from "@feat/gameplay/context/index";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playNewEngineGame } from "@test/helpers/newEngineBroadcast";

import type { ClipLibrary } from "../recorded/library";
import { keyOf, sentencesOf } from "../recorded/library";
import type { BoothLine } from "../types";
import { createCommentaryWriter } from "./index";
import * as PLAYOFFS from "./phrases/playoffs";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

type Series = SeriesStakes["next"];
const decider = (next: Series): SeriesStakes => ({ bestOf: 3, wins: [1, 1], next });

const FINAL: Series = null;

type Last = Pick<PitchEvent, "result" | "outcome" | "battingTeam" | "runs"> & {
  score: [number, number];
};

const VISITORS_BAT = { battingTeam: 0 as const, runs: 0, score: [2, 4] as [number, number] };
const LAST: Record<string, Last> = {
  strikeout: { result: "strikeout", outcome: "swinging_strike", ...VISITORS_BAT },
  fly: { result: "fly_out", outcome: "in_play", ...VISITORS_BAT },
  ground: { result: "ground_out", outcome: "in_play", ...VISITORS_BAT },
  liner: { result: "line_out", outcome: "in_play", ...VISITORS_BAT },
  easy: { result: "ground_out", outcome: "in_play", ...VISITORS_BAT, score: [1, 9] },
  single: { result: "single", outcome: "in_play", battingTeam: 1, runs: 1, score: [3, 4] },
  homer: { result: "homerun", outcome: "in_play", battingTeam: 1, runs: 1, score: [3, 4] },
};

let sample: PitchEvent;
beforeAll(async () => {
  const events = await playNewEngineGame(3);
  sample = events.findLast((e): e is PitchEvent => e.kind === "pitch" && e.result !== null)!;
});

const ending = (last: Last, series?: SeriesStakes): PitchEvent => {
  const { score, ...play } = last;
  const before = { ...sample.before, series };
  const after = { ...sample.after, series, score, gameOver: true };
  const outs = last.runs ? 0 : 1;
  return { ...sample, ...play, outs, before, after, moves: [], endsGame: true, endsHalf: true };
};

const tell = (event: PlayEvent, library?: ClipLibrary) => {
  const writer = createCommentaryWriter(undefined, library);
  writer.reset(event.before);
  const say = (beat: "result" | "final", available: number): BoothLine[] =>
    writer.write({
      beat,
      event,
      presented: event.after,
      available,
      style: "television",
      significance: 1,
    });
  const words = (lines: BoothLine[]) => lines.map(({ text }) => text).join(" ");
  return { result: words(say("result", 9)), final: words(say("final", 24)) };
};

/** The recordings the game has today, and any other words. */
const recordings = (more: readonly string[] = []): ClipLibrary => {
  const file = repositoryPath("public/broadcast/booth/manifest.json");
  const { clips } = JSON.parse(readFileSync(file, "utf8")) as {
    clips: Record<string, Record<string, string>>;
  };
  const known = new Set(more.flatMap(sentencesOf).map(keyOf));
  const has = (by: string, text: string) => keyOf(text) in clips[by] || known.has(keyOf(text));
  return {
    covers: () => true,
    find: (by, text) =>
      has(by, text) || sentencesOf(text).every((words) => has(by, words)) ? [text] : null,
    all: () => [],
    isName: () => false,
    list: "",
    ready: async () => {},
    lost: async () => {},
  };
};

describe("the call of a series and of a title", () => {
  it.each([
    ["strikeout", /^Strike three! That is the title! .+ wins? it!$/, /catcher for that ball/],
    ["fly", /^It's up, and it's caught! That's the title!/, /up there a month/],
    ["ground", /throw is in time! That's the last out! .+ they are the champions!$/, /^Walt\?/],
    ["liner", /^Line drive, and it's caught! That's the last out!/, /Dot, write that down/],
    ["easy", /throw is in time! That's the title!/, /different out loud|chewed up my pencil/],
    ["single", /^The run is in! They've won the title!/, /Then it counts/],
  ])("calls a title won on a %s", (play, call, talk) => {
    const said = tell(ending(LAST[play], decider(FINAL)));
    expect(said.result).toMatch(call);
    expect(said.final).toMatch(talk);
    // Everybody is wished well before the end, and nobody reads out a box score.
    expect(said.final).toMatch(/Walt Brannigan/);
    expect(said.final).not.toMatch(/game ball|final score/i);
  });

  it("calls a home run first, and the title once the run is home", () => {
    const said = tell(ending(LAST.homer, decider(FINAL)));
    expect(said.result).toMatch(/gone|out of here|home run/i);
    expect(said.result).not.toMatch(/title/);
    expect(said.final).toMatch(/^The run is in! They've won the title!/);
  });

  it("says where the winners of a series go", () => {
    expect(tell(ending(LAST.ground, decider("final"))).result).toMatch(
      /^That's the last out, and that's the series! .+ They're going to the final!$/,
    );
    expect(tell(ending(LAST.strikeout, decider("league_final"))).result).toMatch(
      /^Strike three, and that's the series! .+ They're going to the league final!$/,
    );
    expect(tell(ending(LAST.single, decider("final"))).result).toMatch(/^The run scores, and/);
  });

  it("calls any other win as before", () => {
    for (const last of Object.values(LAST)) {
      const plain = tell(ending(last));
      const opener = tell(ending(last, { bestOf: 7, wins: [0, 0], next: null }));
      expect(opener).toEqual(plain);
      expect(`${plain.result} ${plain.final}`).not.toMatch(/title|series|champions/);
    }
  });

  it("calls the usual end of a game with recorded voices, until the new lines are recorded", () => {
    for (const [play, last] of Object.entries(LAST)) {
      const today = tell(ending(last, decider(FINAL)), recordings());
      expect(today.result, play).not.toBe("");
      expect(today.final, play).not.toBe("");
      expect(`${today.result} ${today.final}`).not.toMatch(/title|champions/);
    }
  });

  it("goes over to the new lines as soon as they are all recorded", () => {
    const { TITLE_WON, SERIES_WON, FOR_THE_LOSERS, GOES_TO, LAST_PLAY, WHO_WINS } = PLAYOFFS;
    const endings = [...Object.values(TITLE_WON), ...Object.values(SERIES_WON)].flat();
    const talks = [...endings.map(({ talk }) => talk), ...Object.values(FOR_THE_LOSERS).flat()];
    const spoken = [
      ...endings.map(({ call }) => call.replace(/\{\w+\}/g, "")),
      ...talks.flat().map(([, words]) => words),
      ...Object.values(GOES_TO),
      ...Object.values(LAST_PLAY),
      // A team with no recorded name.
      WHO_WINS.home,
      WHO_WINS.away,
    ];
    const said = tell(ending(LAST.strikeout, decider(FINAL)), recordings(spoken));
    expect(said.result).toBe("Strike three! That is the title! The home team wins it!");
    expect(said.final).toMatch(/^Go ask the catcher for that ball\. Would you hand it over\?/);
    // With one word of an ending missing, all of it waits.
    const gap = spoken.filter((words) => words !== "I'd have to be asleep.");
    expect(tell(ending(LAST.strikeout, decider(FINAL)), recordings(gap)).result).not.toMatch(
      /title/,
    );
  });
});
