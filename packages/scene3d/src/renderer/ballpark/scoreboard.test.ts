import { PerspectiveCamera } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { recorder } from "../../bigscreen/recorder.testHelper";
import { SCREEN } from "../seat/seats";
import type { BoardStats, ScoreboardFeed, TeamLook } from "../types";
import { designFor } from "./design";
import { MeshBuilder } from "./meshBuilder";
import { createScoreboard } from "./scoreboard";

const LOOKS = ["AWY", "HOM"].map((abbreviation, i) => ({
  primary: "#113355",
  secondary: "#ffffff",
  home: i === 1,
  abbreviation,
})) as [TeamLook, TeamLook];

const STATS: BoardStats = {
  runs: [[], []],
  hits: [1, 0],
  homers: [0, 0],
  strikeouts: [0, 0],
  batter: { id: "b", name: "Al Ortiz", today: null },
  pitcher: { name: "Theo Vance", pitches: 0, strikeouts: 0 },
  scoringPosition: false,
  final: false,
};
const feed = (change: Partial<ScoreboardFeed>): ScoreboardFeed => ({
  away: "AWY",
  home: "HOM",
  score: [0, 0],
  inning: 1,
  half: 0,
  balls: 0,
  strikes: 0,
  outs: 0,
  stats: STATS,
  ...change,
});
const inBreak = (commercialLine?: ScoreboardFeed["commercialLine"]) =>
  feed({ half: 1, commercial: "kestrel", commercialLine });

const camera = new PerspectiveCamera(30, 16 / 9, 0.3, 900);
camera.position.set(0, 3, 0);
camera.lookAt(...(SCREEN.centre as [number, number, number]));
camera.updateMatrixWorld();

/** What is drawn on the screen while somebody looks at it for these seconds. */
const watch = (still: boolean) => {
  const { g, calls } = recorder();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(g as never);
  const board = createScoreboard({
    design: designFor("ads", LOOKS[1]),
    teams: LOOKS,
    builders: { painted: new MeshBuilder(), metal: new MeshBuilder() },
    brightness: 1,
    small: false,
  });
  const drawnAt = (time: number): string[] => {
    calls.length = 0;
    board.update(time, still, camera);
    return [...calls];
  };
  board.show(feed({ outs: 2 }));
  drawnAt(9);
  return {
    board,
    drawnAt,
    tellThenDraw: (next: ScoreboardFeed, time: number) => {
      board.show(next);
      return drawnAt(time);
    },
  };
};
const names = (calls: string[]) => calls.some((call) => call.startsWith("fillText(KESTREL AIR"));

beforeEach(() => void vi.stubGlobal("Path2D", class {}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("draws the commercial of a break, moving, between the score and the score", () => {
  const { board, drawnAt, tellThenDraw } = watch(false);
  expect(names(tellThenDraw(inBreak(), 10))).toBe(false);
  // Every 0.1 seconds is a new picture, with nothing new in the game.
  const pictures = [12, 12.1, 12.2, 12.3].map(drawnAt);
  expect(pictures.every(names)).toBe(true);
  expect(new Set(pictures.map((calls) => calls.join())).size).toBe(4);
  expect(names(drawnAt(40))).toBe(false);
  board.dispose();
});

it("shows one finished picture of it to viewers who want less movement, whatever the voice says", () => {
  const { board, drawnAt, tellThenDraw } = watch(true);
  tellThenDraw(inBreak(null), 10);
  const pictures = ([0, 1, 2] as const).map((line) => tellThenDraw(inBreak(line), 12 + line * 3));
  expect(pictures.every(names)).toBe(true);
  expect(new Set(pictures.map((calls) => calls.join())).size).toBe(1);
  // Nothing is drawn again while nothing is new.
  expect(drawnAt(18.5)).toEqual([]);
  board.dispose();

  // At its first moment much of the picture has not come in yet.
  const moving = watch(false);
  moving.tellThenDraw(inBreak(null), 10);
  expect(moving.tellThenDraw(inBreak(0), 10).join()).not.toBe(pictures[0]!.join());
  moving.board.dispose();
});

const HAWKS: TeamLook = { ...LOOKS[1], abbreviation: "HAW" };
const saved = {
  id: "ct_a",
  name: "Hawks",
  city: "Lakewood",
  colors: { primary: "#14305e", secondary: "#ffd700" },
};

/** Everything written on the boards when the park is built. */
const written = (home: TeamLook): string[] => {
  const said: string[] = [];
  const g = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, name) => {
      if (name === "fillText") return (text: string) => said.push(text);
      if (name === "measureText") return (text: string) => ({ width: text.length * 10 });
      if (name === "createLinearGradient" || name === "createRadialGradient")
        return () => ({ addColorStop: () => {} });
      return () => {};
    },
    set: () => true,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(g as never);
  createScoreboard({
    design: designFor("ribbon", home),
    teams: [LOOKS[0], home],
    builders: { painted: new MeshBuilder(), metal: new MeshBuilder() },
    brightness: 1,
    small: true,
  }).dispose();
  return said;
};

it("cheers for the home team by its name on the ribbon boards", () => {
  expect(written({ ...HAWKS, logo: saved })).toContain("LET'S GO HAWKS");
});

it("cheers with the letters of a team that isn't saved any more", () => {
  expect(written(HAWKS)).toContain("LET'S GO HAW");
});
