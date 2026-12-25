import { createPitcherLogEntry } from "@feat/gameplay/context/pitcherLog";
import type { PitchEvent, SubstitutionEvent } from "@feat/gameplay/context/playEvents";
import { Hit } from "@shared/constants/hitTypes";
import { describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";

import { currentBatterId, playerName, shortName } from "../gameFacts";
import { EMPTY_HISTORY, extendHistory, lastResult } from "./atBatHistory";
import { lineupNames } from "./breakGraphics";
import { buildGraphics, careerGraphic } from "./buildGraphics";
import { nextProgram, programGraphics } from "./program";

const start = makeMatchupState();
const starters = ([0, 1] as const).map((team) => [
  createPitcherLogEntry(team, start.rosterPitchers[team][0], start),
]) as typeof start.pitcherGameLog;
const games = [2, 5, 17, 40].map((seed) => playGame(seed, { ...start, pitcherGameLog: starters }));
const all = games.flatMap((game) => game.events);
const pitches = all.filter((event): event is PitchEvent => event.kind === "pitch");
const build = (event: (typeof all)[number]) => buildGraphics(event, EMPTY_HISTORY);

describe("buildGraphics", () => {
  it("gives every event a small set of complete graphics", () => {
    for (const event of all) {
      const graphics = build(event);
      expect(graphics.length).toBeGreaterThan(0);
      expect(graphics.length).toBeLessThanOrEqual(3);
      expect(graphics.filter((g) => g.detail === "" || g.title === "")).toEqual([]);
      expect(new Set(graphics.map((g) => g.id)).size).toBe(graphics.length);
      expect(JSON.stringify(graphics)).not.toMatch(/undefined|NaN|null at|\bmph\b/i);
    }
  });

  it("announces home runs with the right number of runs", () => {
    const homers = pitches.filter((event) => event.result === "homerun");
    expect(homers.length).toBeGreaterThan(0);
    const titles = ["", "Solo home run", "2-run home run", "3-run home run", "Grand slam"];
    for (const event of homers) {
      expect(build(event)[0]).toMatchObject({ kind: "homerun", title: titles[event.runs] });
    }
  });

  it("credits a strikeout to the defense and shows the pitcher first", () => {
    const event = pitches.find((e) => e.result === "strikeout")!;
    const [graphic] = build(event);
    expect(graphic).toMatchObject({ title: "Strikeout", team: 1 - event.battingTeam });
    expect(graphic.people[0].role).toBe("Pitching");
    expect(graphic.people[0].line).toMatch(/[1-9]\d* K/);
  });

  const enders = all.filter(
    (e) => (e.kind === "pitch" || e.kind === "steal") && e.endsHalf && !e.after.gameOver,
  ) as PitchEvent[];

  it("shows the line score of the finished half, and nothing not yet played", () => {
    expect(enders.length).toBeGreaterThan(40);
    for (const event of enders) {
      const graphic = build(event).find((g) => g.kind === "inning")!;
      const { after, battingTeam: team, inning } = event;
      const hits = after.playLog.filter((p) => p.team === team && p.event !== Hit.Walk);
      const during = hits.filter((p) => p.inning === inning).length;
      expect(graphic.title.startsWith(team === 0 ? "Middle" : "End")).toBe(true);
      expect(graphic.detail).toContain(`${after.inningRuns[team][inning - 1] ?? 0} R, ${during} H`);
      expect(Number(/(\d) left/.exec(graphic.detail!)?.[1])).toBeLessThanOrEqual(3);

      const { board } = graphic;
      if (board?.type !== "innings") throw new Error("no line score");
      expect(board.totals[team]).toEqual({ runs: after.score[team], hits: hits.length });
      for (const side of [0, 1] as const) {
        const played = side <= team ? inning : inning - 1;
        board.innings.forEach((n, i) =>
          expect(board.runs[side][i], `${side} in ${n}`).toBe(
            n <= played ? (after.inningRuns[side][n - 1] ?? 0) : null,
          ),
        );
        if (inning <= 9)
          expect(board.runs[side].reduce<number>((sum, runs) => sum + (runs ?? 0), 0)).toBe(
            after.score[side],
          );
      }
    }
  });

  it("keeps the latest nine innings of a long game", () => {
    const event = enders.find((e) => e.inning === 2 && e.battingTeam === 0)!;
    const late = {
      ...event,
      inning: 12,
      after: { ...event.after, inning: 12, inningRuns: [[], []] as [number[], number[]] },
    };
    const board = build(late).find((g) => g.kind === "inning")!.board;
    expect(board).toMatchObject({ when: "Mid 12", innings: [4, 5, 6, 7, 8, 9, 10, 11, 12] });
    expect(board?.type === "innings" && board.runs[1][8]).toBeNull();
  });

  it("names the three hitters who really come up next", () => {
    for (const event of enders) {
      const { after } = event;
      const board = build(event).find((g) => g.kind === "due")!.board;
      if (board?.type !== "due") throw new Error("no hitters");
      const order = after.lineupOrder[after.atBat];
      const first = after.batterIndex[after.atBat];
      expect(board.players.map((p) => p.name)).toEqual(
        [0, 1, 2].map((i) =>
          expect.stringContaining(
            shortName(playerName(after, after.atBat, order[(first + i) % order.length])),
          ),
        ),
      );
    }
  });

  it("leaves a finished game to the final card", () => {
    const enders = all.filter((event) => event.after.gameOver);
    expect(enders).toHaveLength(games.length);
    for (const event of enders) {
      expect(build(event).map((g) => g.kind)).not.toContain("inning");
      expect(build(event).some((g) => g.board)).toBe(false);
    }
  });

  it("shows career numbers on a hitter's first trip only", () => {
    const { events } = games[0];
    const everyone = Object.fromEntries(
      start.lineupOrder.flat().map((id) => [id, "Career .284, 12 HR, 31 RBI"]),
    );
    const book = { batters: everyone, pitchers: {} };
    const shown = events.flatMap((event) =>
      buildGraphics(event, EMPTY_HISTORY, book)
        .filter((g) => g.kind === "career")
        .map(() => currentBatterId(event.after)),
    );
    // A pitching change introduces the hitter again, so look at who, not how often.
    const leadoff = start.lineupOrder[0][0];
    expect(new Set(shown)).toEqual(
      new Set(start.lineupOrder.flat().filter((id) => id !== leadoff)),
    );
    const again = events.filter(
      (e) => (e.after.batterPlateAppearances[e.after.atBat][currentBatterId(e.after)] ?? 0) > 0,
    );
    expect(again.length).toBeGreaterThan(20);
    for (const event of again)
      expect(buildGraphics(event, EMPTY_HISTORY, book).some((g) => g.kind === "career")).toBe(
        false,
      );
  });

  it("introduces the next batter after each plate appearance within a half", () => {
    for (const event of pitches) {
      const introduces = build(event).some((g) => g.kind === "matchup");
      expect(introduces).toBe(event.result !== null && !event.endsHalf && !event.endsGame);
    }
  });

  it("names both players in a pitching change", () => {
    const change = all.find((event) => event.kind === "pitching_change")!;
    const [graphic] = build(change);
    expect(graphic).toMatchObject({ kind: "roster", title: "Pitching change" });
    expect(graphic.detail).toMatch(/^Replaces .+/);
    expect(graphic.people[0].role).toBe("Now pitching");
  });

  it("gives a new pitcher career numbers until there is a line from today", () => {
    const change = all.find(
      (event): event is SubstitutionEvent => event.kind === "pitching_change",
    )!;
    const book = { batters: {}, pitchers: { [change.inId]: "Career 3.21 ERA" } };
    expect(buildGraphics(change, EMPTY_HISTORY, book)[0].people[0].line).toBe("Career 3.21 ERA");
  });

  it("knows who has batted in saves from before plate appearances were counted", () => {
    const { after } = pitches.find((e) => e.inning === 6 && e.result && !e.endsHalf)!;
    const id = currentBatterId(after);
    const careers = { batters: { [id]: "Career .284, 12 HR, 31 RBI" }, pitchers: {} };
    expect(careerGraphic({ ...after, batterPlateAppearances: [{}, {}] }, careers)).toBeNull();
  });

  it("tells apart hitters who share a surname, and even an initial", () => {
    const ids = start.lineupOrder[0];
    const names = ["Rafael Young", "Roberto Young", "Ana Reyes", "Luis Reyes", "Gus Hale"];
    const overrides = Object.fromEntries(names.map((nickname, i) => [ids[i], { nickname }]));
    const state = { ...start, playerOverrides: [overrides, {}] as typeof start.playerOverrides };
    expect(lineupNames(state, 0).slice(0, 5)).toEqual([
      "Ra. Young",
      "Ro. Young",
      "A. Reyes",
      "L. Reyes",
      "Hale",
    ]);
  });

  it("goes back to the break after a manager's move, with the new player due up", () => {
    const ender = enders[0];
    const { after } = ender;
    const team = after.atBat;
    const slot = after.batterIndex[team];
    const outId = after.lineupOrder[team][slot];
    const inId = after.rosterBench[team][0];
    const order = after.lineupOrder.map((ids) => ids.map((id) => (id === outId ? inId : id)));
    const move: SubstitutionEvent = {
      kind: "pinch_hitter",
      seq: ender.seq + 1,
      inning: after.inning,
      battingTeam: team,
      team,
      inId,
      outId,
      before: after,
      after: { ...after, lineupOrder: order as [string[], string[]] },
    };
    const atBreak = nextProgram({ revealed: null, play: null }, ender);
    const program = nextProgram(atBreak, move);
    expect(program).toEqual({ revealed: move, play: ender });
    const careers = { batters: { [inId]: "Career .284, 12 HR, 31 RBI" }, pitchers: {} };
    const graphics = programGraphics(program, { state: after, history: EMPTY_HISTORY, careers });
    expect(graphics.map((g) => g.kind)).toEqual(["roster", "inning", "due", "career"]);
    // Same ids, so what was already seen before the move is not shown again.
    expect(graphics.slice(1, 3).map((g) => g.id)).toEqual(
      build(ender)
        .filter((g) => g.board)
        .map((g) => g.id),
    );
    const due = graphics[2].board;
    expect(due?.type === "due" && due.players[0].name).toContain(
      shortName(playerName(move.after, team, inId)),
    );
  });
});

it("introduces a pinch runner as a runner, and says for whom and where", () => {
  const { before } = games[0].events[0];
  const [outId] = before.lineupOrder[0];
  const [inId] = before.rosterBench[0];
  const [card, ...rest] = build({
    kind: "pinch_runner",
    seq: 7,
    inning: 1,
    battingTeam: 0,
    team: 0,
    base: 1,
    inId,
    outId,
    before,
    after: before,
  });
  expect(card).toMatchObject({
    kind: "roster",
    title: "Pinch runner",
    detail: `For ${playerName(before, 0, outId)} at second`,
    people: [{ role: "Now running", name: playerName(before, 0, inId) }],
  });
  expect(rest).toEqual([]);
});

describe("at-bat history", () => {
  const { events } = games[0];
  const history = extendHistory(EMPTY_HISTORY, events);
  const repeat = events.find(
    (e): e is PitchEvent =>
      e.kind === "pitch" &&
      e.result !== null &&
      events.some(
        (o) => o.kind === "pitch" && o.result && o.batterId === e.batterId && o.seq < e.seq,
      ),
  )!;

  it("never reveals a result the audience has not seen", () => {
    const first = events.find((e) => e.kind === "pitch" && e.result)! as PitchEvent;
    expect(lastResult(history, first.batterId, first.seq - 1)).toBeUndefined();
    expect(lastResult(history, first.batterId, first.seq)).toBeDefined();
    expect(lastResult(history, repeat.batterId, repeat.seq - 1)).toBeDefined();
  });

  it("is the same however the events arrive", () => {
    const stepwise = events.reduce(
      (known, _, i) => extendHistory(known, events.slice(Math.max(0, i - 63), i + 1)),
      EMPTY_HISTORY,
    );
    expect(stepwise).toEqual(history);
    expect(extendHistory(history, events)).toBe(history);
  });

  it("forgets everything when events were missed", () => {
    const early = extendHistory(EMPTY_HISTORY, events.slice(0, 40));
    const late = extendHistory(early, events.slice(100, 101));
    expect(late.atBats.every((atBat) => atBat.seq >= events[100].seq)).toBe(true);
  });
});
