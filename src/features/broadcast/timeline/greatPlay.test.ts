import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import type { AiredBeat } from "../booth/testing/transcript";
import { airGame, makeNamedMatchup } from "../booth/testing/transcript";
import { CHASE, GREAT_PLAY } from "../booth/writer/phrases/greatPlays";
import { buildPlayScript } from "./buildScript";

const GAMES = 6;
const greatCalls = Object.values(GREAT_PLAY).flat();
/** Lines with a name in them are left out: they are not written the way they are said. */
const isGreatCall = (text: string) => greatCalls.some((words) => text.includes(words));

describe("great plays, over whole games", () => {
  const outs: { event: PitchEvent; motions: string[]; great: string | null | undefined }[] = [];
  const aired: AiredBeat[] = [];
  beforeAll(async () => {
    for (let seed = 1; seed <= GAMES; seed++) {
      await takeTurn();
      const initial = makeNamedMatchup(seed);
      const { events } = playGame(seed, initial);
      aired.push(...airGame(events, initial));
      for (const event of events) {
        if (event.kind !== "pitch" || !event.contact || !event.outs) continue;
        const script = buildPlayScript(event, { stage: null, pacing: "realistic" });
        const fielder = script.actors.find(({ role }) => role === script.hit?.fielder);
        const motions = fielder?.segments.map(({ motion }) => motion as string) ?? [];
        outs.push({ event, motions, great: script.hit?.great });
      }
    }
  }, 300_000);

  it("stand out: a few a game, and most outs are routine", () => {
    const great = outs.filter((out) => out.great);
    expect(great.length / GAMES).toBeGreaterThan(2);
    expect(great.length / GAMES).toBeLessThan(9);
    expect(great.length / outs.length).toBeLessThan(0.35);
  });

  it("include every dive and leap in the picture", () => {
    const flying = outs.filter(({ motions }) =>
      motions.some((motion) => motion === "field_dive" || motion === "field_leap"),
    );
    expect(flying.length).toBeGreaterThan(3);
    expect(flying.filter(({ great }) => !great)).toEqual([]);
  });

  it("get a call of their own, and routine outs never do", () => {
    const results = aired.filter(
      ({ beat, event, request }) =>
        beat === "result" && event.kind === "pitch" && event.runs === 0 && request.ball,
    );
    const calls = results.map(({ lines, request }) => ({
      great: request.ball?.great,
      text: lines.map(({ text }) => text).join(" "),
    }));
    const special = calls.filter(({ great }) => great);
    expect(special.filter(({ text }) => isGreatCall(text)).length / special.length).toBeGreaterThan(
      0.85,
    );
    expect(calls.filter(({ great, text }) => !great && isGreatCall(text))).toEqual([]);
    expect(special.filter(({ text }) => /put away for the out|Routine/.test(text))).toEqual([]);
  });

  it("do not give themselves away while the ball is in the air", () => {
    const flights = aired.filter(({ beat, request }) => beat === "contact" && request.ball);
    expect(flights.filter(({ request }) => request.ball?.great)).toEqual([]);
    const chased = flights.filter(({ lines }) => lines.some(({ text }) => CHASE.includes(text)));
    const outsOf = (beats: typeof chased) =>
      beats.filter(({ event }) => event.kind === "pitch" && event.outs > 0).length;
    // Said of balls that fall in and of balls that are caught.
    expect(outsOf(chased)).toBeGreaterThan(0);
    expect(chased.length - outsOf(chased)).toBeGreaterThan(0);
  });
});
