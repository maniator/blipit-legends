import { createPitcherLogEntry } from "@feat/gameplay/context/pitcherLog";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { Hit } from "@shared/constants/hitTypes";
import { describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";

import { EMPTY_HISTORY, extendHistory, lastResult } from "./atBatHistory";
import { buildGraphics } from "./buildGraphics";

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

  it("summarizes each finished half from the play log", () => {
    const enders = all.filter(
      (e) => (e.kind === "pitch" || e.kind === "steal") && e.endsHalf,
    ) as PitchEvent[];
    for (const event of enders) {
      const graphic = build(event).find((g) => g.kind === "inning")!;
      const { after, battingTeam: team, inning } = event;
      const hits = after.playLog.filter(
        (p) => p.inning === inning && p.team === team && p.event !== Hit.Walk,
      ).length;
      expect(graphic.title.startsWith(team === 0 ? "Middle" : "End")).toBe(true);
      expect(graphic.detail).toContain(`${after.inningRuns[team][inning - 1] ?? 0} R, ${hits} H`);
      expect(Number(/(\d) left/.exec(graphic.detail!)?.[1])).toBeLessThanOrEqual(3);
    }
  });

  it("introduces the next batter after each plate appearance, except when the game is over", () => {
    for (const event of pitches) {
      const introduces = build(event).some((g) => g.kind === "matchup");
      expect(introduces).toBe((event.result !== null || event.endsHalf) && !event.endsGame);
    }
  });

  it("names both players in a pitching change", () => {
    const change = all.find((event) => event.kind === "pitching_change")!;
    const [graphic] = build(change);
    expect(graphic).toMatchObject({ kind: "roster", title: "Pitching change" });
    expect(graphic.detail).toMatch(/^Replaces .+/);
    expect(graphic.people[0].role).toBe("Now pitching");
  });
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
