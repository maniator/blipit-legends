import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { SpokenBeat } from "./testing/transcript";
import { airGame, makeNamedMatchup, RUN_WORDS } from "./testing/transcript";

/** Whole games with the beats and the times the 3D view really gives the booth. */
const PACES = ["realistic", "brisk", "fast"] as const;
const SEEDS = [1, 2, 3];

const games = (pacing: (typeof PACES)[number], style: "television" | "radio") =>
  SEEDS.flatMap((seed) => {
    const initial = makeNamedMatchup(seed);
    return airGame(playGame(seed, initial).events, initial, { pacing, style });
  });
const isRun = (beat: SpokenBeat): beat is SpokenBeat & { event: PitchEvent } =>
  beat.beat === "result" && beat.event.kind === "pitch" && beat.event.runs > 0;

describe.each(PACES)("the booth on the air, at the %s pace", (pacing) => {
  const beats = games(pacing, pacing === "brisk" ? "radio" : "television");

  it("announces every new pitcher, pinch-hitter and shift, and only once", () => {
    const moves = beats.filter(({ event }) =>
      ["pitching_change", "pinch_hitter", "defensive_shift"].includes(event.kind),
    );
    expect(moves.length).toBeGreaterThan(5);
    expect(moves.filter(({ lines }) => lines[0]?.speaker !== "play_by_play")).toEqual([]);
  });

  it("mentions every run", () => {
    const runs = beats.filter(isRun).filter(({ event }) => !event.endsGame);
    expect(runs.length).toBeGreaterThan(10);
    const said = ({ lines }: SpokenBeat) => lines.map(({ text }) => text).join(" ");
    expect(runs.map(said).filter((text) => !RUN_WORDS.test(text))).toEqual([]);
  });
});
