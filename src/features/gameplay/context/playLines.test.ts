import type { State } from "@feat/gameplay/context/index";
import type { PitchEvent, RunnerMove, StealEvent } from "@feat/gameplay/context/playEvents";
import { playLinesOf, withPlayLines } from "@feat/gameplay/context/playLines";
import { Hit } from "@shared/constants/hitTypes";
import { describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";
import { makeNewEngineTeams, startNewEngineGame } from "@test/helpers/newEngine";

const BAT = "bat";
const RUN = "run";
const state = (): State => ({
  ...makeMatchupState(),
  playerOverrides: [{ [BAT]: { nickname: "Al Ortiz" }, [RUN]: { nickname: "Bo Reed" } }, {}],
});
const move = (over: Partial<RunnerMove>): RunnerMove =>
  ({ playerId: BAT, from: "batter", to: "out", ...over }) as RunnerMove;

const around = () => {
  const before = state();
  return { before, after: before, inning: 3, battingTeam: 0 as const, seq: 1 };
};
const pitch = (over: Partial<PitchEvent>): PitchEvent =>
  ({
    kind: "pitch",
    ...around(),
    batterId: BAT,
    outcome: "in_play",
    result: null,
    moves: [],
    runs: 0,
    ...over,
  }) as PitchEvent;
const steal = (over: Partial<StealEvent>): StealEvent =>
  ({ kind: "steal", ...around(), batterId: BAT, moves: [], runs: 0, ...over }) as StealEvent;

const told = (event: PitchEvent | StealEvent) => withPlayLines(event.after, [event]).game.plays;

const tally = (game: State) => {
  const runs = [0, 0];
  for (const line of playLinesOf(game)) runs[line.half] += line.runs;
  return runs;
};

/** Two teams of generated players only: the usual matchup has a bench of people without names. */
const namedMatchup = () => makeMatchupState(undefined, undefined, { reserves: 0, relievers: 0 });

/** Lines about somebody by number, or worse. */
const nameless = (game: State) =>
  playLinesOf(game).filter(({ text }) => /undefined|A player|Batter \d/.test(text));

describe("play-by-play lines", () => {
  it("leaves out a pitch that finished nothing", () => {
    const event = pitch({});
    expect(withPlayLines(event.after, [event])).toEqual({ game: event.after, events: [event] });
  });

  it.each([
    [{ result: "single" as const, runs: 1 }, "1B", "Al Ortiz singles"],
    [{ result: "strikeout" as const, moves: [move({})] }, "K", "Al Ortiz strikes out"],
    [
      { result: "strikeout" as const, moves: [move({ to: 0 })] },
      "K",
      "Al Ortiz strikes out, but the ball gets away and he is safe",
    ],
    [
      { result: "walk" as const, outcome: "intentional_walk" as const },
      "IBB",
      "Al Ortiz is walked on purpose",
    ],
    [
      { runs: 1, moves: [move({ playerId: RUN, from: 2, to: "home" })] },
      "Run",
      "Bo Reed scores with Al Ortiz at bat",
    ],
  ])("says who did what: %o", (over, tag, text) => {
    expect(told(pitch(over))).toEqual([
      { inning: 3, half: 0, tag, text, runs: "runs" in over ? over.runs : 0 },
    ]);
  });

  it("tells of outs on the bases", () => {
    const moves = [move({ playerId: RUN, from: 0, to: "out", outAt: 1 })];
    expect(told(pitch({ moves }))).toMatchObject([{ text: "Bo Reed is out on the bases" }]);
    expect(told(pitch({ result: "line_out", moves }))).toMatchObject([
      { text: "Al Ortiz lines out, and Bo Reed is out on the bases" },
    ]);
  });

  it("names the runner of a steal, not the batter", () => {
    const runner = { playerId: RUN, from: 0 as const };
    expect(told(steal({ success: true, moves: [move({ ...runner, to: 1 })] }))).toMatchObject([
      { tag: "SB", text: "Bo Reed steals second" },
    ]);
    // On to third, as the throw got away.
    expect(told(steal({ success: true, moves: [move({ ...runner, to: 2 })] }))).toMatchObject([
      { tag: "SB", text: "Bo Reed steals second" },
    ]);
    const out = move({ ...runner, to: "out", outAt: 1 });
    expect(told(steal({ success: false, moves: [out] }))).toMatchObject([
      { tag: "CS", text: "Bo Reed is caught stealing second" },
    ]);
  });

  it("goes on from the hits of a save without lines", () => {
    const before = state();
    before.playLog = [
      {
        inning: 1,
        half: 0,
        batterNum: 2,
        batterName: "Cy Lane",
        playerId: "c",
        team: 0,
        event: Hit.Homerun,
        runs: 2,
      },
    ];
    expect(told(pitch({ before, after: before, result: "single" }))).toMatchObject([
      { text: "Cy Lane hits a home run", runs: 2 },
      { text: "Al Ortiz singles" },
    ]);
  });

  it("gives every state around an event the lines up to then, so 3D gives nothing away", () => {
    const events = [pitch({ result: "single" }), pitch({ result: "double" })];
    const { game, events: shown } = withPlayLines(events[1].after, events);
    expect(shown.map((e) => [e.before.plays?.length ?? 0, e.after.plays?.length])).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(game.plays).toHaveLength(2);
  });

  it("accounts for every run of whole games, on both engines", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const { final } = playGame(seed, namedMatchup());
      expect(tally(final), `today's engine, ${seed}`).toEqual(final.score);
      expect(nameless(final)).toEqual([]);

      const game = startNewEngineGame(seed, makeNewEngineTeams());
      while (!game.view().gameOver) game.pitch();
      expect(tally(game.view()), `new engine, ${seed}`).toEqual(game.view().score);
      expect(nameless(game.view())).toEqual([]);
    }
  });
});
