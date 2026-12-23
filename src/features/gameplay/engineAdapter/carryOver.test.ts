import { openSaved, type Running } from "@blipit/engine";
import { problemsIn } from "@blipit/engine/testing";
import { computePitcherGameStats } from "@feat/careerStats/utils/computePitcherGameStats";
import type { State } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { checkGameInvariants } from "@feat/gameplay/context/invariants";
import { throwPitch } from "@feat/gameplay/context/newEngine";
import reducer from "@feat/gameplay/context/reducer";
import { findPitchersOfRecord } from "@feat/leagues/utils/pitchersOfRecord";
import { describe, expect, it } from "vitest";

import { makeNewEngineTeams, WATCHING } from "@test/helpers/newEngine";

import { type CarriedGame, carryOver } from "./carryOver";
import { newEngine } from "./session";
import type { Session } from "./sessionType";

const SEED = 77;

const started = (): State =>
  reducer(() => {})(createFreshGameState(["away", "home"]), {
    type: "setTeams",
    payload: makeNewEngineTeams(),
  });

/** A game already underway, built from the teams the screens set. */
const underway = (over: Partial<State> = {}): State => {
  const base = started();
  return {
    ...base,
    pitchKey: 24,
    inning: 4,
    atBat: 1,
    outs: 1,
    balls: 2,
    strikes: 1,
    score: [2, 1],
    inningRuns: [
      [2, 0, 0],
      [0, 1, 0],
    ],
    baseLayout: [1, 0, 0],
    baseRunnerIds: [base.lineupOrder[1][0], null, null],
    ...over,
  };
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

/** A previous version never wrote down who scored a run, nor who made an out in the field. */
const NOT_KNOWN = ["batters' runs don't add up", "putouts and outs differ"];
const boxOf = ({ game, book }: Running) =>
  problemsIn(game, book).filter((problem) => !NOT_KNOWN.includes(problem));

describe("a saved game goes on where it stands", () => {
  it("carries the teams before the first pitch, then plays to a box score that adds up", () => {
    const old = started();
    const carried = carryOver(old, "game", SEED);
    expect(carried).not.toBeNull();
    const problems: string[] = [];
    const { view, running } = playOut(reopen(carried!), (now) =>
      problems.push(...checkGameInvariants(now).map(({ message }) => message)),
    );
    expect(problems).toEqual([]);
    expect(boxOf(running)).toEqual([]);
    expect(view.gameOver).toBe(true);
    expect(view.officialScore?.winnerId).toBeTruthy();
    expect(view.officialScore?.loserId).toBeTruthy();
    for (const { teamIdx, result } of computePitcherGameStats(view.pitcherGameLog, view.score)) {
      const line = running.book.teams[teamIdx].pitchers[result.pitcherId];
      expect(line).toMatchObject({ outs: result.outsPitched, r: result.runsAllowed });
    }
  });

  it("keeps the inning, the count, the score and the runners, then finishes", () => {
    const old = underway();
    const { view, running } = reopen(carryOver(old, "game", SEED)!);
    for (const field of [
      "inning",
      "atBat",
      "outs",
      "balls",
      "strikes",
      "score",
      "baseLayout",
    ] as const)
      expect(view[field], field).toEqual(old[field]);
    expect(running.game.now.bases[0]?.id).toBe(old.baseRunnerIds[0]);
    expect(checkGameInvariants(view)).toEqual([]);
    const problems: string[] = [];
    const end = playOut(reopen(carryOver(old, "game", SEED)!), (now) =>
      problems.push(...checkGameInvariants(now).map(({ message }) => message)),
    );
    expect(problems).toEqual([]);
    expect(boxOf(end.running)).toEqual([]);
    expect(end.view.gameOver).toBe(true);
    expect(end.view.score[0]).toBeGreaterThanOrEqual(old.score[0]);
  });

  it("still knows who started when a reliever is in", () => {
    const base = underway();
    const starter = base.pitcherGameLog[1][0].pitcherId;
    const reliever = base.rosterPitchers[1][1];
    const old: State = {
      ...base,
      activePitcherIdx: [base.activePitcherIdx[0], 1],
      pitcherGameLog: [
        base.pitcherGameLog[0],
        [
          base.pitcherGameLog[1][0],
          {
            ...base.pitcherGameLog[1][0],
            pitcherId: reliever,
            pitchesThrown: 4,
            outsPitched: 1,
            battersFaced: 2,
          },
        ],
      ],
    };
    const { running, view } = reopen(carryOver(old, "game", SEED)!);
    expect(running.game.setup.teams[1].startingPitcher).toBe(starter);
    expect(running.game.now.teams[1].fielders.P).toBe(reliever);
    expect(running.game.now.teams[1].used).toContain(starter);
    expect(view.activePitcherIdx[1]).toBe(1);
  });

  it("goes on in extra innings with the runner on second, before the first pitch", () => {
    const ninth = underway({
      inning: 5,
      atBat: 0,
      outs: 0,
      balls: 0,
      strikes: 0,
      baseLayout: [0, 0, 0],
      baseRunnerIds: [null, null, null],
    });
    const old: State = {
      ...ninth,
      inning: 10,
      atBat: 0,
      score: [2, 2],
      inningRuns: [
        [2, 0, 0, 0, 0, 0, 0, 0, 0],
        [2, 0, 0, 0, 0, 0, 0, 0, 0],
      ],
      baseLayout: [0, 1, 0],
      baseRunnerIds: [null, "A3", null],
    };
    const { running } = reopen(carryOver(old, "game", SEED)!);
    expect(running.game.now.asked).toContain("half:fresh");
    expect(running.book.now.fresh).toBe(true);
    expect(running.game.now.bases[1]?.id).toBe("A3");
    expect(playOut(reopen(carryOver(old, "game", SEED)!)).view.gameOver).toBe(true);
  });

  it("knows who would win and lose when the game is already over", () => {
    const last = underway({ gameOver: true, pitchKey: 90, inning: 9, score: [4, 2] });
    const [away, home] = last.pitcherGameLog.map((log) =>
      log.map(({ pitcherId, ...line }) => ({ ...line, playerId: pitcherId })),
    );
    const length = Math.max(last.inningRuns[0].length, last.inning);
    const lineScore = last.inningRuns.map((runs) =>
      Array.from({ length }, (_, i) => runs[i] ?? 0),
    ) as [number[], number[]];
    const official = findPitchersOfRecord({ lineScore, pitchers: [away, home] });
    const { game } = carryOver(last, "game", SEED)!;
    expect(game.snapshot).toBeNull();
    if (!official) return;
    const { toWin, toLose } = game.book.now;
    expect({ toWin, toLose }).toEqual({ toWin: official.winnerId, toLose: official.loserId });
  });
});
