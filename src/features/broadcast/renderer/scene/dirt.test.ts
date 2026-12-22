import type { Dirt } from "@blipit/scene3d/renderer/types";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, describe, expect, it } from "vitest";

import { filmGame } from "../../regressions/games.testHelper";
import { Laundry } from "./dirt";

/** Movements that bring someone down to the clay, or on a knee in it. */
const DOWN = /^(slide_|field_(dive|ground|backhand|tag)|catcher_receive|pitch_(windup|stretch))/;
const FALLS = ["slide_feet", "slide_head", "field_dive", "field_layout"];

/** All of it together, to compare one moment with another. */
const total = ({ worn, hip, chest }: Dirt) => worn + hip + chest;

describe("dirt on uniforms", () => {
  let scripts: PlayScript[];
  beforeAll(() => {
    scripts = filmGame(42);
  }, 300_000);

  const trackOf = (script: PlayScript, role: string) =>
    script.actors.find((track) => track.role === role)!;
  const dirtAt = (laundry: Laundry, script: PlayScript, role: string) =>
    total(laundry.dirtOf(script, trackOf(script, role), 0));
  /** The same play with somebody else in one of the jobs. */
  const withNew = (script: PlayScript, role: string, id: string): PlayScript => {
    const { team, playerId } = trackOf(script, role);
    const swap = (ids: string[] = []) => ids.map((each) => (each === playerId ? id : each));
    const { before } = script.event;
    const lineupOrder = before.lineupOrder.map((ids, i) => (i === team ? swap(ids) : ids));
    return {
      ...script,
      event: { ...script.event, before: { ...before, lineupOrder } as typeof before },
      actors: script.actors.map((t) => (t.playerId === playerId ? { ...t, playerId: id } : t)),
    };
  };

  it("builds up through a game, and never washes off", () => {
    const laundry = new Laundry();
    const worn = new Map<string, number>();
    let falls = 0;
    for (const script of scripts) {
      laundry.watch(script);
      for (const track of script.actors) {
        const who = `${track.team}:${track.playerId}`;
        const start = total(laundry.dirtOf(script, track, 0));
        const after = laundry.dirtOf(script, track, script.duration + 5);
        const end = total(after);
        if (track.team === null) expect(end, "umpires stay clean").toBe(0);
        for (const part of Object.values(after)) expect(part).toBeLessThanOrEqual(1);
        expect(start, who).toBeGreaterThanOrEqual((worn.get(who) ?? 0) - 1e-9);
        const fell =
          track.playerId && track.segments.find(({ motion }) => FALLS.includes(motion))?.motion;
        if (fell) {
          falls++;
          // One slide is enough to see from the stands, where it touched the ground.
          expect(fell === "slide_feet" ? after.hip : after.chest, who).toBeGreaterThanOrEqual(0.6);
        }
        const down = track.segments.some(({ motion }) => DOWN.test(motion));
        if (!down || !track.playerId) expect(end, who).toBe(start);
        worn.set(who, end);
      }
    }
    expect(falls).toBeGreaterThan(0);
  });

  it("shows people in a replay as clean as they were, whatever happened since", () => {
    const laundry = new Laundry();
    const dirt = (script: PlayScript) => script.actors.map((t) => laundry.dirtOf(script, t, 0));
    const live = scripts.map((script) => {
      laundry.watch(script);
      return dirt(script);
    });
    scripts.forEach((script, i) => {
      laundry.watch(script);
      expect(dirt(script)).toEqual(live[i]);
    });
  });

  it("comes on over the slide instead of all at once", () => {
    const laundry = new Laundry();
    scripts.forEach((script) => laundry.watch(script));
    const script = scripts.find(({ actors }) =>
      actors.some((t) => t.playerId && t.segments.some(({ motion }) => FALLS.includes(motion))),
    )!;
    const track = script.actors.find(
      (t) => t.playerId && t.segments.some((s) => FALLS.includes(s.motion)),
    )!;
    for (let t = 0; t < script.duration; t += 1 / 60) {
      const [from, to] = [t, t + 1 / 60].map((at) => total(laundry.dirtOf(script, track, at)));
      const step = to - from;
      expect(step).toBeLessThan(0.04);
    }
    const [before, after] = [0, script.duration].map((at) => laundry.dirtOf(script, track, at));
    expect(total(after) - total(before)).toBeGreaterThan(0.5);
  });

  it("sends a late substitute in clean, and one who changes jobs keeps the old clay", () => {
    const late = scripts.findIndex(({ event, actors }) => {
      const catcher = actors.some(({ role, playerId }) => role === "C" && playerId);
      return event.before.inning >= 7 && catcher;
    });
    const laundry = new Laundry();
    scripts.slice(0, late).forEach((script) => laundry.watch(script));
    const subbed = withNew(scripts[late], "C", "fresh-catcher");
    laundry.watch(subbed);
    expect(dirtAt(laundry, subbed, "C")).toBe(0);
    const regular = new Laundry();
    scripts.slice(0, late + 1).forEach((script) => regular.watch(script));
    const clay = dirtAt(regular, scripts[late], "C");
    expect(clay).toBeGreaterThan(0.15);
    const catcher = scripts[late].actors.find(({ role }) => role === "C")!;
    const atFirst: ActorTrack = { ...catcher, role: "1B" };
    expect(total(regular.dirtOf(scripts[late], atFirst, 0))).toBe(clay);
  });

  it("starts everybody clean, and leaves those clean who never went down", () => {
    const laundry = new Laundry();
    const down = new Set<string>();
    let spotless = 0;
    for (const script of scripts) {
      laundry.watch(script);
      for (const track of script.actors) {
        const who = `${track.team}:${track.playerId}`;
        if (!down.has(who)) {
          expect(total(laundry.dirtOf(script, track, 0)), `#${script.event.seq} ${who}`).toBe(0);
          if (track.playerId && script.event.before.inning >= 8) spotless++;
        }
        if (track.segments.some(({ motion }) => DOWN.test(motion))) down.add(who);
      }
    }
    expect(spotless).toBeGreaterThan(0);
  });

  it("starts over when another game is loaded, and only then", () => {
    const laundry = new Laundry();
    scripts.forEach((script) => laundry.watch(script));
    const last = scripts.at(-1)!;
    const dirty = (script: PlayScript) =>
      script.actors.some((track) => total(laundry.dirtOf(script, track, 0)) > 0);
    // The picture that stands in for a play that could not be shown is a session event too.
    const pause: PlayScript = {
      ...last,
      event: { ...last.event, kind: "session", seq: last.event.seq + 1 } as PlayScript["event"],
    };
    laundry.watch(pause);
    expect(dirty(pause)).toBe(true);
    // The same teams in the same inning, opened from the saved games.
    const before = { ...last.event.before, gameInstanceId: "another-game" };
    const other: PlayScript = { ...last, actors: [], event: { ...last.event, before } };
    laundry.watch(other);
    expect(dirty({ ...last, event: { ...last.event, before, seq: 9999 } })).toBe(false);
  });
});
