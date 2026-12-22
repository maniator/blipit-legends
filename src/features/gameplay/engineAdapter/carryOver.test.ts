import { openSaved, type Running } from "@blipit/engine";
import { problemsIn } from "@blipit/engine/testing";
import { computePitcherGameStats } from "@feat/careerStats/utils/computePitcherGameStats";
import type { State } from "@feat/gameplay/context/index";
import { checkGameInvariants } from "@feat/gameplay/context/invariants";
import { throwPitch } from "@feat/gameplay/context/newEngine";
import { findPitchersOfRecord } from "@feat/leagues/utils/pitchersOfRecord";
import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";
import { describe, expect, it } from "vitest";

import { makeNewEngineTeams, WATCHING } from "@test/helpers/newEngine";
import { simulateGame } from "@test/helpers/simulateGame";

import { type CarriedGame, carryOver } from "./carryOver";
import { newEngine } from "./session";
import type { Session } from "./sessionType";

const SEED = 77;

/** Every state that a game of the old engine went through, with both managers at work. */
const statesOf = (seed: number): State[] => {
  const states: State[] = [];
  const roles = (side: string) =>
    Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`${side}-arm${n}`, n % 4 === 1 ? "SP" : "RP"]));
  simulateGame({
    seed,
    setup: makeNewEngineTeams(),
    pitcherRoles: [roles("A"), roles("H")],
    onStep: ({ after }) => void states.push(after),
  });
  return states;
};

/** Through the file or database, as every carried game goes. */
const reopen = ({ game, view }: CarriedGame): Session => {
  const opened = openSaved(JSON.parse(JSON.stringify(game)));
  if (!opened.ok) throw new Error(`not opened: ${opened.why}`);
  return { running: opened.running, view, closed: [], notes: [] };
};

const playOut = (session: Session, afterPitch: (view: State) => void = () => {}): Session => {
  let now = session;
  for (let i = 0; i < 2000 && !now.view.gameOver; i++) {
    now = newEngine.act(now, throwPitch(WATCHING)).game as Session;
    afterPitch(now.view);
  }
  if (!now.view.gameOver) throw new Error("The game never ended");
  return now;
};

/** The old engine never wrote down who scored a run, nor who made an out in the field. */
const NOT_KNOWN = ["batters' runs don't add up", "putouts and outs differ"];
const boxOf = ({ game, book }: Running) =>
  problemsIn(game, book).filter((problem) => !NOT_KNOWN.includes(problem));

const GAMES = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ seed, states: statesOf(seed) }));
const EVERY = 23;

describe("a game of the old engine goes on where it stands", () => {
  it.each(GAMES)("game $seed, stopped at many points", ({ seed, states }) => {
    const live = states.filter(({ gameOver, pitchKey }) => !gameOver && pitchKey > 0);
    for (let i = seed; i < live.length; i += EVERY) {
      const old = live[i];
      const { view, running } = reopen(carryOver(old, "game", SEED)!);
      const at = `state ${i}`;
      for (const field of [
        ...(["inning", "atBat", "outs", "balls", "strikes", "score", "baseLayout"] as const),
        ...(["baseRunnerIds", "lineupOrder", "batterIndex", "activePitcherIdx"] as const),
        ...(["pitcherPitchCount", "pitcherBattersFaced", "batterPlateAppearances"] as const),
        ...(["playLog", "outLog", "strikeoutLog", "pitcherGameLog", "pitchKey"] as const),
      ])
        expect(view[field], `${at}: ${field}`).toEqual(old[field]);
      for (const side of [0, 1] as const) {
        for (const id of old.substitutedOut[side]) expect(view.substitutedOut[side]).toContain(id);
        const { teams } = running.book;
        expect(teams[side].line.reduce((sum, runs) => sum + runs, 0)).toBe(old.score[side]);
        const { playLog, strikeoutLog, outLog } = old;
        const shown = computeBattingStatsFromLogs(side, playLog, strikeoutLog, outLog);
        const hits = Object.values(shown).reduce((sum, one) => sum + one.hits, 0);
        expect(teams[side].hits, at).toBe(hits);
      }
      expect(checkGameInvariants(view)).toEqual([]);
    }
  });

  it.each(GAMES)(
    "game $seed is played to its end, and its box score adds up",
    ({ seed, states }) => {
      const live = states.filter(({ gameOver, pitchKey }) => !gameOver && pitchKey > 0);
      for (const share of [0.1, 0.5, 0.8, 0.99]) {
        const old = live[Math.floor(live.length * share)];
        const problems: string[] = [];
        const { view, running } = playOut(reopen(carryOver(old, "game", SEED + seed)!), (now) =>
          problems.push(...checkGameInvariants(now).map(({ message }) => message)),
        );
        expect(problems).toEqual([]);
        expect(boxOf(running)).toEqual([]);
        expect(view.playLog.length).toBeGreaterThanOrEqual(old.playLog.length);
        expect(view.officialScore?.winnerId).toBeTruthy();
        expect(view.officialScore?.loserId).toBeTruthy();
        for (const { teamIdx, result } of computePitcherGameStats(
          view.pitcherGameLog,
          view.score,
        )) {
          const line = running.book.teams[teamIdx].pitchers[result.pitcherId];
          expect(line).toMatchObject({ outs: result.outsPitched, r: result.runsAllowed });
        }
      }
    },
  );

  it("knows who would win and lose", () => {
    for (const { states } of GAMES) {
      const last = states.at(-1)!;
      const [away, home] = last.pitcherGameLog.map((log) =>
        log.map(({ pitcherId, ...line }) => ({ ...line, playerId: pitcherId })),
      );
      const length = last.inningRuns[0].length;
      const lineScore = last.inningRuns.map((runs) =>
        Array.from({ length }, (_, i) => runs[i] ?? 0),
      ) as [number[], number[]];
      const official = findPitchersOfRecord({ lineScore, pitchers: [away, home] });
      const { game } = carryOver(last, "game", SEED)!;
      expect(game.snapshot).toBeNull();
      if (official) expect(game.book.now.toLose).toBe(official.loserId);
    }
  });
});
