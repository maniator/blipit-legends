import { distance } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { buildPregame, isUntouched, RUNDOWN } from "./pregame";
import { stageAfter } from "./stage";

const SEEDS = [1, 2, 3, 4];
const games = SEEDS.map((seed) => playGame(seed).events);
const sessionFor = ({ before, inning, battingTeam }: PlayEvent): PlayEvent => ({
  kind: "session",
  seq: 0,
  before,
  after: before,
  inning,
  battingTeam,
});

describe("the pregame", () => {
  it.each(["realistic", "brisk", "fast"] as const)("keeps to its rundown at %s", (pacing) => {
    for (const [first] of games) {
      const script = buildPregame(sessionFor(first), { pacing });
      expect(script.duration).toBeCloseTo(RUNDOWN[pacing].ready, 1);
      expect(script.cues.some(({ kind }) => kind === "reveal")).toBe(false);
      expect(script.boards!.at(-1)!.board).toBeNull();
      for (const list of [script.boards!, script.shots]) {
        const times = list.map(({ t }) => t);
        expect(times).toEqual([...times].sort((a, b) => a - b));
        expect(times.at(-1)).toBeLessThan(script.duration);
      }
      // Nobody can follow a picture that is gone at once.
      const cuts = script.shots.map(({ t }, i) => (script.shots[i + 1]?.t ?? Infinity) - t);
      expect(Math.min(...cuts)).toBeGreaterThan(2);
    }
  });

  it("wastes nobody's time on a reading that cannot be heard, or on graphics a seat does not have", () => {
    const [first] = games[0];
    const length = (options: object) =>
      buildPregame(sessionFor(first), { pacing: "realistic", ...options }).duration;
    expect(length({ read: false })).toBeCloseTo(RUNDOWN.unread.ready, 1);
    expect(length({ fromStands: true })).toBeCloseTo(RUNDOWN.seat.ready, 1);
    expect(length({ fromStands: true, pacing: "brisk" })).toBeCloseTo(RUNDOWN.seat.ready, 1);
    expect(length({ fromStands: true, pacing: "fast" })).toBeCloseTo(RUNDOWN.fast.ready, 1);
  });

  it("gives every three hitters their turn on the screen, whoever reads them", () => {
    for (const pacing of ["realistic", "brisk"] as const)
      for (const read of [true, false]) {
        const { boards } = buildPregame(sessionFor(games[0][0]), { pacing, read });
        const turns = boards!.flatMap(({ t, board }, i) =>
          board?.kind === "lineup" ? [boards![i + 1].t - t] : [],
        );
        expect(turns).toHaveLength(6);
        expect(Math.min(...turns)).toBeGreaterThan(2.5);
      }
  });

  it("shows the pitcher getting loose the whole time", () => {
    for (const [first] of games) {
      const { spareBalls, duration } = buildPregame(sessionFor(first), { pacing: "realistic" });
      const thrown = spareBalls.flat().filter(({ kind }) => kind === "flight");
      expect(thrown.length).toBeGreaterThan(12);
      expect(Math.max(...thrown.map(({ t1 }) => t1))).toBeGreaterThan(duration - 20);
    }
  });

  it("leads to a first pitch that needs little time", () => {
    for (const [first] of games) {
      const script = buildPregame(sessionFor(first), { pacing: "realistic" });
      const pitch = buildPlayScript(first, { stage: stageAfter(script), pacing: "realistic" });
      const booth = pitch.cues.filter(({ kind }) => kind === "booth");
      expect(booth[0]).toMatchObject({ beat: "matchup" });
      expect(booth[1].t).toBeLessThan(16);
      const mound = pitch.actors.find(({ role }) => role === "P")!;
      const was = script.actors.find(({ role }) => role === "P")!;
      const [a, b] = [sampleRoot(mound, 0).at, sampleRoot(was, script.duration).at];
      expect(distance(a, b)).toBeLessThan(0.3);
    }
  });

  it("is only for a game in which nothing has happened", () => {
    const { before } = games[0][0];
    const changed: Partial<State>[] = [
      { balls: 1 },
      { inning: 2 },
      { atBat: 1 },
      { pitcherPitchCount: [0, 1] },
      { gameOver: true },
    ];
    expect(isUntouched(before)).toBe(true);
    for (const patch of changed) expect(isUntouched({ ...before, ...patch })).toBe(false);
  });
});
