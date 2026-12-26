import type { MotionName } from "@blipit/scene3d/motion/types";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import type { AiredBeat } from "../booth/testing/transcript";
import { airGame, makeNamedMatchup } from "../booth/testing/transcript";
import type { BoothLine } from "../booth/types";
import { hasAdvance } from "../booth/writer/advances";
import { CHASE, GREAT_PLAY } from "../booth/writer/phrases/greatPlays";
import { buildPlayScript } from "./buildScript";
import { DIVES } from "./handling";

const GAMES = 6;
const greatCalls = Object.values(GREAT_PLAY).flat();
/** Lines with a name in them are left out: they are not written the way they are said. */
const wordsOf = (lines: BoothLine[]) => lines.map(({ text }) => text).join(" ");
/** That the inning or the game is over. */
const CLOSES = /inning|side|three out|aboard|left on|strands|ball game|it's over|final out/i;
const isGreatCall = (text: string) => greatCalls.some((words) => text.includes(words));

describe("great plays, over whole games", () => {
  const outs: { event: PitchEvent; motions: MotionName[]; great: string | null | undefined }[] = [];
  const inTheAir: { event: PitchEvent; chased: boolean }[] = [];
  const lateCues: string[] = [];
  const aired: AiredBeat[] = [];
  beforeAll(async () => {
    for (let seed = 1; seed <= GAMES; seed++) {
      await takeTurn();
      const initial = makeNamedMatchup(seed);
      const { events } = playGame(seed, initial);
      aired.push(...airGame(events, initial));
      for (const event of events) {
        if (event.kind !== "pitch" || !event.contact) continue;
        const script = buildPlayScript(event, { stage: null, pacing: "realistic" });
        for (const { t, kind } of script.cues)
          if (kind === "booth" && script.hit?.great && t > script.duration)
            lateCues.push(`${event.result} at ${t}`);
        if (/line_drive|_fly/.test(event.contact) && script.hit?.fielder?.endsWith("F"))
          inTheAir.push({ event, chased: script.hit.chased === true });
        if (!event.outs) continue;
        const fielder = script.actors.find(({ role }) => role === script.hit?.fielder);
        const motions = fielder?.segments.map(({ motion }) => motion) ?? [];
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
      motions.some((motion) => DIVES.has(motion) || /^field_(wall_)?leap$/.test(motion)),
    );
    expect(flying.length).toBeGreaterThan(3);
    expect(flying.filter(({ great }) => !great)).toEqual([]);
    // Nobody makes a catch on a ground ball.
    const grounders = outs.filter(({ event }) => event.result === "ground_out");
    expect(grounders.filter(({ great }) => great === "dive" || great === "leap")).toEqual([]);
    expect(grounders.some(({ great }) => great === "stop")).toBe(true);
  });

  it("get a call of their own, and routine outs never do", () => {
    const results = aired.filter(
      ({ beat, event, request }) =>
        beat === "result" && event.kind === "pitch" && event.runs === 0 && request.ball,
    );
    // With a runner on his way, the catch has a call of its own.
    const catches = new Map(
      aired.filter(({ beat }) => beat === "caught").map(({ event, lines }) => [event, lines]),
    );
    // The outs of a double play are called one by one, as they are made: `booth/writer/outs`.
    const turned = new Set(
      aired.filter(({ beat, heard }) => beat === "second_out" && heard.length).map((a) => a.event),
    );
    expect(turned.size).toBeGreaterThan(0);
    const calls = results
      .filter(({ event }) => !turned.has(event))
      .map(({ event, lines, request }) => ({
        great: request.ball?.great,
        text: `${wordsOf(catches.get(event) ?? [])} ${wordsOf(lines)}`,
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
    expect(flights.some(({ lines }) => lines.some(({ text }) => CHASE.includes(text)))).toBe(true);
    const chasedAfter = (ends: (event: PitchEvent) => boolean) => {
      const balls = inTheAir.filter(({ event }) => ends(event));
      return balls.filter(({ chased }) => chased).length / balls.length;
    };
    const caught = chasedAfter(({ outs }) => outs > 0);
    const fellIn = chasedAfter(({ outs, result }) => !outs && result !== "homerun");
    const gone = chasedAfter(({ result }) => result === "homerun");
    // Hearing it must not tell which of the three it will be.
    expect(caught).toBeGreaterThan(0.2);
    expect(fellIn).toBeGreaterThan(0.2);
    expect(gone).toBeGreaterThan(0.2);
  });

  it("are not always called the same way", () => {
    const calls = aired.filter(
      ({ beat, request, event }) =>
        (beat === "result" || beat === "caught") &&
        request.ball?.great &&
        event.kind === "pitch" &&
        event.runs === 0,
    );
    const used = new Set(
      calls.flatMap(({ lines }) =>
        greatCalls.filter((words) => lines.some(({ text }) => text.includes(words))),
      ),
    );
    expect(used.size).toBeGreaterThanOrEqual(Math.min(calls.length, greatCalls.length) * 0.5);
  });

  it("still close the inning and the game", () => {
    const last = aired.filter(
      ({ beat, request, event }) =>
        beat === "result" &&
        request.ball?.great &&
        event.kind === "pitch" &&
        event.runs === 0 &&
        event.endsHalf,
    );
    expect(last.length).toBeGreaterThan(3);
    const closed = last.filter(({ heard }) => CLOSES.test(wordsOf(heard)));
    expect(closed.length / last.length).toBeGreaterThan(0.8);
  });

  it("are called to the end before anybody talks about them", () => {
    const calls = aired.filter(({ beat, request }) => beat === "result" && request.ball?.great);
    expect(calls.filter(({ lines, heard }) => lines.length > 0 && !heard.length)).toEqual([]);
  });

  it("are over before the runner who tagged up is called, and he is nearly always called", () => {
    const plays = aired.filter(
      ({ beat, event }) =>
        beat === "result" && event.kind === "pitch" && hasAdvance(event) && event.runs === 0,
    );
    expect(plays.length).toBeGreaterThan(5);
    const silent = plays.filter(({ heard }) => !/third|second|move/.test(wordsOf(heard)));
    expect(silent.length / plays.length).toBeLessThan(0.1);
    const catches = aired.filter(({ beat }) => beat === "caught");
    expect(catches.length).toBeGreaterThan(0);
    expect(catches.filter(({ heard }) => !heard.length)).toEqual([]);
  });

  it("leave every cue inside its own play", () => {
    expect(lateCues).toEqual([]);
  });
});
