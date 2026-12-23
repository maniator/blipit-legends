import { problemsIn } from "@blipit/engine/testing";
import { computePitcherGameStats } from "@feat/careerStats/utils/computePitcherGameStats";
import { checkGameInvariants } from "@feat/gameplay/context/invariants";
import type { RunnerMove } from "@feat/gameplay/context/playEvents";
import { summarizeGame } from "@feat/gameplay/sim/summarizeGame";
import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";
import { beforeAll, describe, expect, it } from "vitest";

import {
  makeNewEngineTeams,
  type NewEngineGame,
  startNewEngineGame,
} from "@test/helpers/newEngine";

/*
 * Whole games on the new engine, read through the state that today's screens use. The engine's own
 * box score says what that state has to add up to.
 */

const GAMES = 6;
const POSITIONS_IN_FIELD = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];

const fastTeams = () => {
  const { playerOverrides } = makeNewEngineTeams();
  for (const team of playerOverrides)
    Object.values(team).forEach((player, i) => {
      if (i % 2 === 0) player.speedMod = 20;
    });
  return { playerOverrides };
};

describe("whole games on the new engine", () => {
  const games: NewEngineGame[] = [];
  const problems: string[] = [];
  const events: ReturnType<NewEngineGame["events"]> = [];

  beforeAll(() => {
    for (let seed = 1; seed <= GAMES; seed++) {
      const game = startNewEngineGame(seed, fastTeams());
      let last = 0;
      for (let i = 0; i < 2000 && !game.view().gameOver; i++) {
        const lines = game.log.length;
        const view = game.pitch();
        for (const { message } of checkGameInvariants(view)) problems.push(`${seed}: ${message}`);
        if (game.log.length === lines) problems.push(`${seed}: a pitch without a word`);
        const news = game.events().filter((event) => event.seq > last);
        if (news.some((event, n) => event.seq !== last + 1 + n))
          problems.push(`${seed}: an event was lost`);
        last = news.at(-1)?.seq ?? last;
        events.push(...news);
      }
      games.push(game);
    }
  }, 60_000);

  it("finishes every game with nothing impossible on the way", () => {
    expect(problems).toEqual([]);
    for (const game of games) {
      expect(game.view().gameOver).toBe(true);
      const { running } = game.session();
      expect(problemsIn(running.game, running.book)).toEqual([]);
    }
  });

  it("40, same: batting stats on the screens match the box score", () => {
    for (const game of games) {
      const { playLog, strikeoutLog, outLog } = game.view();
      for (const side of [0, 1] as const) {
        const shown = computeBattingStatsFromLogs(side, playLog, strikeoutLog, outLog);
        const { batters, hits } = game.session().running.book.teams[side];
        for (const [id, line] of Object.entries(batters)) {
          if (line.pa === 0) continue;
          expect(shown[id], id).toMatchObject({
            atBats: line.ab,
            hits: line.h,
            doubles: line.doubles,
            triples: line.triples,
            homers: line.hr,
            walks: line.bb,
            strikeouts: line.so,
            rbi: line.rbi,
            sacFlies: line.sf,
          });
        }
        expect(Object.values(shown).reduce((sum, one) => sum + one.hits, 0)).toBe(hits);
      }
    }
  });

  it("40, same: pitching stats match the box score, runs charged to who let them on", () => {
    for (const game of games) {
      const shown = computePitcherGameStats(game.view().pitcherGameLog, game.view().score);
      for (const side of [0, 1] as const)
        expect(
          shown.filter(({ teamIdx }) => teamIdx === side).map(({ result }) => result.pitcherId),
        ).toEqual(game.session().running.book.teams[side].mound);
      for (const { teamIdx, result } of shown) {
        const line = game.session().running.book.teams[teamIdx].pitchers[result.pitcherId];
        expect(result).toMatchObject({
          outsPitched: line.outs,
          battersFaced: line.bf,
          pitchesThrown: line.pitches,
          hitsAllowed: line.h,
          walksAllowed: line.bb,
          strikeoutsRecorded: line.so,
          runsAllowed: line.r,
          earnedRuns: line.er,
          homersAllowed: line.hr,
        });
      }
    }
  });

  it("a reliever gave up the lead only if the other team caught up while pitching to them", () => {
    let relievers = 0;
    for (const game of games) {
      const log = game.view().pitcherGameLog;
      for (const side of [0, 1] as const) {
        expect(log[side][0].gaveUpLead).toBeUndefined();
        for (const [i, line] of log[side].entries()) {
          if (i === 0) continue;
          relievers++;
          const lead = (score: readonly [number, number]) => score[side] - score[1 - side];
          const entered = lead(line.scoreOnEntry);
          const left = lead(log[side][i + 1]?.scoreOnEntry ?? game.view().score);
          if (entered > 0 && left <= 0) expect(line.gaveUpLead).toBe(true);
          if (line.runsAllowed === 0 && entered > 0 && left >= entered)
            expect(line.gaveUpLead).toBe(false);
        }
      }
    }
    expect(relievers).toBeGreaterThan(5);
  });

  it("saves, holds and blown saves are those of the engine's own scorer", () => {
    for (const game of games) {
      const { pitcherGameLog, score, officialScore } = game.view();
      const { teams } = game.session().running.book;
      for (const { teamIdx, result } of computePitcherGameStats(
        pitcherGameLog,
        score,
        officialScore?.winnerId,
      )) {
        const { decision } = teams[teamIdx].pitchers[result.pitcherId];
        expect(result.saves).toBe(decision === "save" ? 1 : 0);
        expect(result.holds).toBe(decision === "hold" ? 1 : 0);
        // The scorer names one decision for each, and a win or a loss goes first.
        if (decision === "blownSave") expect(result.blownSaves).toBe(1);
      }
    }
  });

  it("the runs by inning and the score agree with the box score", () => {
    for (const game of games) {
      const { score, inningRuns } = game.view();
      const { teams } = game.session().running.book;
      expect(score).toEqual([teams[0].runs, teams[1].runs]);
      expect(inningRuns).toEqual([teams[0].line, teams[1].line]);
    }
  });

  it("the scoreboard's errors match the box score, player by player", () => {
    let seen = 0;
    for (const game of games) {
      const { errorLog, outLog } = game.view();
      const { teams } = game.session().running.book;
      for (const side of [0, 1] as const) {
        const errors = errorLog.filter(({ team }) => team === side);
        expect(errors).toHaveLength(teams[side].errors);
        for (const [id, line] of Object.entries(teams[side].fielders))
          expect(errors.filter(({ playerId }) => playerId === id)).toHaveLength(line.errors);
      }
      expect(errorLog.every(({ position }) => POSITIONS_IN_FIELD.includes(position))).toBe(true);
      expect(outLog.filter((entry) => entry.reachedOnError).length).toBeLessThanOrEqual(
        errorLog.length,
      );
      seen += errorLog.length;
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("every play event tells the same story as the score", () => {
    for (const event of events) {
      if (event.kind !== "pitch" && event.kind !== "steal") continue;
      const { before, after, battingTeam, moves, outs, runs } = event;
      expect(after.score[battingTeam] - before.score[battingTeam]).toBe(runs);
      const to = (where: RunnerMove["to"]) => moves.filter((move) => move.to === where);
      expect(to("home")).toHaveLength(runs);
      expect(to("out")).toHaveLength(outs);
      if (event.endsHalf || event.endsGame) continue;
      for (const base of [0, 1, 2] as const)
        expect(to(base).map(({ playerId }) => playerId)).toEqual(
          after.baseRunnerIds[base] ? [after.baseRunnerIds[base]] : [],
        );
    }
    expect(events.some((event) => event.kind === "steal")).toBe(true);
  });

  it("a result says how many innings an extra-inning game took", () => {
    // About one game in ten is tied after nine. Which ones changes with every tuning of the engine.
    const seeds = Array.from({ length: 200 }, (_, i) => i + 1);
    for (const seed of seeds) {
      const game = startNewEngineGame(seed);
      game.playOut();
      const lastPitch = game.events().findLast((event) => event.kind === "pitch");
      if (!lastPitch || lastPitch.before.inning <= 9) continue;
      const { innings, lineScore } = summarizeGame(game.view());
      expect(innings).toBe(lastPitch.before.inning);
      expect(lineScore[0]).toHaveLength(innings);
      return;
    }
    expect.unreachable("no game went to extra innings");
  });

  it("the same seed plays the same game", () => {
    const again = startNewEngineGame(1, fastTeams());
    again.playOut();
    expect(again.log).toEqual(games[0].log);
    expect(again.view()).toEqual(games[0].view());
  });
});
