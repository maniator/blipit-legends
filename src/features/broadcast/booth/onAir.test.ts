import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { AiredBeat } from "./testing/transcript";
import { airGame, makeNamedMatchup, RUN_WORDS } from "./testing/transcript";

/** Whole games with the beats and the times the 3D view really gives the booth. */
const PACES = ["realistic", "brisk", "fast"] as const;
const SEEDS = [1, 2, 3, 4, 5];
/** At Fast, three events within two seconds can crowd one out. */
const MISSED = 0.05;

const withShifts = { ...DEFAULT_MANAGER_DECISION_VALUES, defensiveShiftEnabled: true };
const games = (pacing: (typeof PACES)[number], style: "television" | "radio") =>
  SEEDS.flatMap((seed) => {
    const initial = makeNamedMatchup(seed);
    return airGame(playGame(seed, initial, withShifts).events, initial, { pacing, style });
  });
/** Enough to find a beat that went wrong. */
const inWords = ({ event, request, lines }: AiredBeat) =>
  `#${event.seq} ${request.available.toFixed(1)} s: ${lines.map(({ text }) => text).join(" / ")}`;
const isRun = (beat: AiredBeat): beat is AiredBeat & { event: PitchEvent } =>
  beat.beat === "result" && beat.event.kind === "pitch" && beat.event.runs > 0;

describe.each(PACES)("the booth on the air, at the %s pace", (pacing) => {
  const beats = games(pacing, pacing === "brisk" ? "radio" : "television");

  it("announces every new pitcher, pinch-hitter and shift, and only once", () => {
    const all = ["pitching_change", "pinch_hitter", "defensive_shift"].map((kind) =>
      beats.filter(({ event }) => event.kind === kind),
    );
    for (const moves of all) expect(moves.length).toBeGreaterThan(3);
    // Counted together: a handful of pitching changes is too few for a share of them.
    const moves = all.flat();
    expect(new Set(moves.map(({ event }) => event)).size).toBe(moves.length);
    const lost = moves.filter(({ heard }) => heard[0]?.speaker !== "play_by_play");
    expect(lost.length / moves.length, lost.map(inWords).join("\n")).toBeLessThan(MISSED);
  });

  it("mentions every run", () => {
    const runs = beats.filter(isRun).filter(({ event }) => !event.endsGame);
    expect(runs.length).toBeGreaterThan(10);
    const said = ({ heard }: AiredBeat) => heard.map(({ text }) => text).join(" ");
    const unsaid = runs.map(said).filter((text) => !RUN_WORDS.test(text));
    expect(unsaid.length / runs.length, unsaid.join("\n")).toBeLessThan(MISSED);
  });

  it.runIf(pacing === "realistic")(
    "gives the score when the game is tied or the lead changes",
    () => {
      const swings = beats.filter(isRun).filter(({ event: { before, after, battingTeam: us } }) => {
        const lead = ({ score }: typeof before) => score[us] - score[1 - us];
        return lead(before) <= 0 && lead(after) >= 0;
      });
      expect(swings.length).toBeGreaterThan(3);
      const told = swings.filter(({ event, heard }) => event.endsGame || heard.length > 1);
      expect(told.length / swings.length).toBeGreaterThan(0.8);
    },
  );
});
