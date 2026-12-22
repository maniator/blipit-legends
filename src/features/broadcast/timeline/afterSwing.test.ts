import type { ActorSegment } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PitchEvent, PlayEvent, SubstitutionEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame, playUntil } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";

const events = [2, 3, 5, 42].flatMap((seed) => playGame(seed).events);
const pitches = events.filter((e): e is PitchEvent => e.kind === "pitch");
const film = (event: PlayEvent): PlayScript =>
  buildPlayScript(event, { stage: null, pacing: "realistic" });
const hitterOf = (script: PlayScript): ActorSegment[] =>
  script.actors.find(({ role }) => role === "batter" || role === "relief")!.segments;
const after = (segments: ActorSegment[], motion: string): ActorSegment | undefined =>
  segments[segments.findIndex((s) => s.motion === motion) + 1];

describe("a swing that puts nothing in play", () => {
  it.each(["swinging_strike", "foul"])("comes back round before anything else, %s", (outcome) => {
    const swings = pitches.filter((e) => e.outcome === outcome).slice(0, 12);
    expect(swings).toHaveLength(12);
    for (const event of swings) {
      const recover = after(hitterOf(film(event)), "bat_swing");
      expect(recover?.motion).toBe("bat_recover");
      expect(recover!.t1 - recover!.t0).toBeGreaterThan(0.8);
    }
  });
});

it("a hitter who strikes out finishes the swing, or steps out, before the head goes down", () => {
  const outs = pitches.filter((e) => e.result === "strikeout").slice(0, 16);
  const before = outs.map((event) => {
    const segments = hitterOf(film(event));
    const slump = segments.find((s) => s.motion === "dejected")!;
    const done = segments[segments.indexOf(slump) - 1];
    expect(slump.t0).toBeGreaterThan(segments.find((s) => /bat_swing|bat_take/.test(s.motion))!.t1);
    return segments.some((s) => s.motion === "bat_swing" && s.t0 < slump.t0)
      ? `swung, ${segments.some((s) => s.motion === "bat_recover")}`
      : `looked, ${done.motion}`;
  });
  expect(new Set(before)).toEqual(new Set(["swung, true", "looked, bat_step_out"]));
});

it("every pinch hitter takes a practice swing", () => {
  const wanted = (e: PlayEvent): e is SubstitutionEvent => e.kind === "pinch_hitter";
  const changes = playUntil(2, { wanted, count: 9 }).flat().filter(wanted);
  expect(changes.length).toBeGreaterThan(8);
  for (const event of changes) {
    const script = film(event);
    const hitter = script.actors.find((actor) => actor.playerId === event.inId)!;
    const swing = hitter.segments.find(({ motion }) => motion === "bat_loosen");
    expect(swing).toBeDefined();
    expect(swing!.t1).toBeLessThanOrEqual(script.duration);
  }
});

it("a bunter leaves the box in stride, bat in hand until the hands are free", () => {
  const wanted = (e: PlayEvent) =>
    e.kind === "pitch" && e.contact === "bunt" && e.outcome === "in_play";
  const runs = playUntil(2, { wanted, count: 4 })
    .flat()
    .filter(wanted)
    .map(film)
    .filter((script) => hitterOf(script).some(({ motion }) => motion === "bat_bunt_run"));
  expect(runs.length).toBeGreaterThan(0);
  for (const script of runs) {
    const { segments, equipment } = script.actors.find(({ role }) => role === "batter")!;
    const run = segments.find((s) => s.motion === "bat_bunt_run")!;
    expect(after(segments, "bat_bunt")).toBe(run);
    // Letting go of the bat cuts the clip in two.
    const last = segments.filter((s) => s.motion === "bat_bunt_run").pop()!;
    expect(segments[segments.indexOf(last) + 1].motion).toMatch(/^(run|jog)$/);
    expect(equipment.batUntil).toBeGreaterThan(run.t0);
    expect(equipment.batUntil).toBeLessThanOrEqual(last.t1);
  }
}, 300_000);
