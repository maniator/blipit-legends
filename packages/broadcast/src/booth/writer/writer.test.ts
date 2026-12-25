import type { PlayEvent, State } from "@feat/gameplay/context/index";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import type { PlayedGame } from "@test/helpers/broadcast";
import { makeMatchupState, playGame } from "@test/helpers/broadcast";

import type { ClipLibrary } from "../recorded/library";
import type { SpokenBeat } from "../testing/transcript";
import { asScript, makeNamedMatchup, narrate } from "../testing/transcript";
import type { BoothRequest } from "../types";
import { hasAdvance } from "./advances";
import { BANTER } from "./banter/index";
import { createCommentaryWriter, fitToTime } from "./index";
import { CONTACT } from "./phrases/contact";
import { GREAT_PLAY } from "./phrases/greatPlays";
import { RADIO_SHOWS, TV_SHOWS } from "./phrases/promos";
import * as RES from "./phrases/results";
import { fill } from "./tokens";
import { countWords, scoreWords } from "./tokens";
import { estimateSeconds, spell } from "./words";

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

interface Aired {
  initial: State;
  game: PlayedGame;
  tv: SpokenBeat[];
  radio: SpokenBeat[];
}
let aired: Aired[] = [];

beforeAll(() => {
  aired = SEEDS.map((seed) => {
    // Every fourth game uses stock rosters, which have positions but no player names.
    const initial = seed % 4 === 0 ? makeMatchupState() : makeNamedMatchup(seed);
    const game = playGame(seed, initial);
    return {
      initial,
      game,
      tv: narrate(game.events, initial),
      radio: narrate(game.events, initial, { style: "radio" }),
    };
  });
});

const allBeats = () => aired.flatMap((a) => [...a.tv, ...a.radio]);
const TALK = new Set([
  ...BANTER.flatMap((e) => e.lines.map((l) => l.text)),
  ...[...TV_SHOWS, ...RADIO_SHOWS].flatMap(({ lines }) => lines),
]);
/** What is said about tonight's game. Their stories, arguments and promos are checked separately. */
const aboutTheGame = (beats: SpokenBeat[]): SpokenBeat[] =>
  beats.map((b) => ({ ...b, lines: b.lines.filter((l) => !TALK.has(l.text)) }));
const textOf = (beat: SpokenBeat) => beat.lines.map((l) => l.text).join(" ");
const pitchBeats = (beat: SpokenBeat["beat"]) =>
  allBeats().filter((b) => b.beat === beat && b.event.kind === "pitch") as (SpokenBeat & {
    event: PitchEvent;
  })[];

describe("a great play without its own recordings", () => {
  it("still gets called, in the ordinary words", () => {
    const great = Object.values(GREAT_PLAY).flat();
    const writer = createCommentaryWriter(undefined, {
      covers: () => true,
      find: (_, text) => (great.includes(text) ? null : ["clip"]),
    } as ClipLibrary);
    const { game, initial } = aired[0];
    writer.reset(initial);
    const event = game.events.find(
      (e): e is PitchEvent =>
        e.kind === "pitch" &&
        e.result === "fly_out" &&
        !e.endsHalf &&
        e.runs === 0 &&
        !hasAdvance(e),
    )!;
    const lines = writer.write({
      beat: "result",
      event,
      presented: event.after,
      available: 4.8,
      style: "television",
      significance: 0.5,
      ball: { toward: "left", fielder: "LF", great: "dive" },
    });
    expect(lines).toHaveLength(1);
    expect(great).not.toContain(lines[0].text);
  });
});

describe("commentary writer over complete games", () => {
  it("says the same thing for the same game", () => {
    const { game, initial, tv } = aired[0];
    expect(asScript(narrate(game.events, initial))).toBe(asScript(tv));
  });

  it("never leaves a template hole, a stray symbol or a player id on air", () => {
    for (const beat of allBeats()) {
      for (const { text } of beat.lines) {
        expect(text).not.toMatch(/[{}_]|undefined|null|NaN|\d|\s\s|\bthe the\b/);
        expect(text).toMatch(/^"?[A-Z].*[.!?…]"?$/);
      }
    }
  });

  it("does not assume anyone's pronouns", () => {
    for (const beat of aboutTheGame(allBeats())) {
      expect(textOf(beat)).not.toMatch(/\b(he|him|his|she|her|hers)\b/i);
    }
  });

  it("calls the count that is on the board", () => {
    const counts = [0, 1, 2, 3].flatMap((b) => [0, 1, 2].map((s) => countWords(b, s)));
    for (const { event, lines } of pitchBeats("result")) {
      if (event.result) continue;
      const said = lines.map((l) => l.text.toLowerCase()).join(" ");
      const right = countWords(event.after.balls, event.after.strikes);
      for (const count of counts) if (count !== right) expect(said).not.toContain(count);
    }
  });

  it("calls the outs and the score that follow from the play", () => {
    const wrongScore = /\b(\w+) to (nothing|\w+)\b/g;
    for (const { event, lines } of pitchBeats("result")) {
      if (!event.result) continue;
      const said = lines.map((l) => l.text.toLowerCase()).join(" ");
      const outs = event.before.outs + event.outs;
      if (outs !== 1) expect(said).not.toMatch(/\bone out\b/);
      if (outs !== 2) expect(said).not.toContain("two down");
      if (event.endsHalf === false)
        expect(said).not.toMatch(/side is retired|side retired|three out|\binning\b/);
      if (event.runs === 0) continue;
      const [a, h] = event.after.score;
      for (const [, hi, lo] of said.matchAll(wrongScore)) {
        const isScore = Array.from({ length: 40 }, (_, n) => spell(n)).includes(hi);
        if (isScore)
          expect(`${hi} to ${lo}`).toBe(a === h ? `${spell(a)} to ${lo}` : scoreWords(a, h));
      }
    }
  });

  it("names only players who are in the game", () => {
    for (const { tv, initial } of aired.filter((a) => a.initial.gameInstanceId)) {
      const known = new Set(
        initial.playerOverrides.flatMap((team) =>
          Object.values(team).flatMap((p) => p.nickname?.split(" ") ?? []),
        ),
      );
      const batterCalls = tv.filter((b) => b.beat === "matchup");
      for (const { event, lines } of batterCalls) {
        const id = (event as PitchEvent).batterId;
        const name = initial.playerOverrides[event.battingTeam][id]?.nickname ?? "";
        const last = name.split(" ").pop()!;
        expect(known.has(last)).toBe(true);
        expect(lines.map((l) => l.text).join(" ")).toContain(last);
      }
    }
  });

  it("gets the final score and the winner right", () => {
    for (const { tv, game } of aired) {
      const last = textOf(tv.filter((b) => b.beat === "final").pop()!).toLowerCase();
      const [a, h] = game.final.score;
      expect(last).toContain(` ${spell(Math.max(a, h))}, `);
      const loser = Math.min(a, h);
      expect(last).toContain(` ${loser === 0 ? "nothing" : spell(loser)}.`);
    }
  });

  it("keeps to the time it is given, except for the call itself", () => {
    for (const { lines, request } of allBeats()) {
      if (lines.length < 2) continue;
      const seconds = lines.reduce((sum, l) => sum + estimateSeconds(l.text), 0);
      expect(seconds).toBeLessThanOrEqual(request.available + 0.001);
    }
  });

  it("stays varied across a game", () => {
    for (const { tv } of aired) {
      const color = aboutTheGame(tv).flatMap((b) => b.lines.filter((l) => l.speaker === "color"));
      const texts = color.map((l) => l.text);
      // Jim does not repeat himself in close succession, and rarely at all.
      texts.forEach((t, i) => expect(texts.slice(i + 1, i + 9)).not.toContain(t));
      expect(new Set(texts).size / texts.length).toBeGreaterThan(0.75);
      const calls = tv.flatMap((b) => b.lines.map((l) => l.text));
      calls.forEach((t, i) => expect(calls[i + 1]).not.toBe(t));
    }
  });

  it("leaves more silence on television than on radio", () => {
    for (const { tv, radio } of aired) {
      const words = (beats: SpokenBeat[]) => beats.map(textOf).join(" ").length;
      expect(words(tv)).toBeLessThan(words(radio) * 0.9);
    }
  });
});

describe("spoilers", () => {
  const SECRET = new Set([
    "after",
    "outcome",
    "result",
    "moves",
    "outs",
    "runs",
    "success",
    "swung",
    "endsHalf",
    "endsGame",
    "pitchType",
  ]);
  const BEFORE_REVEAL = new Set(["matchup", "between_pitches", "windup", "contact", "welcome"]);

  it("cannot look at the outcome before it is revealed", () => {
    const { game, initial } = aired[1];
    const writer = createCommentaryWriter();
    writer.reset(initial);
    for (const { beat, request } of narrate(game.events, initial)) {
      const guarded = BEFORE_REVEAL.has(beat)
        ? ({
            ...request,
            event: new Proxy(request.event, {
              get(target, key, receiver) {
                if (SECRET.has(String(key))) throw new Error(`${beat} read event.${String(key)}`);
                return Reflect.get(target, key, receiver);
              },
            }) as PlayEvent,
            get significance(): number {
              throw new Error(`${beat} read significance`);
            },
          } as BoothRequest)
        : request;
      expect(() => writer.write(guarded)).not.toThrow();
    }
  });
});

describe("direction and location", () => {
  it("does not claim where the ball went unless told", () => {
    const { game, initial } = aired[2];
    const script = asScript(aboutTheGame(narrate(game.events, initial, { withBall: false })));
    expect(script).not.toMatch(/to (left|right|center|left-center|right-center)( field)?[.!,]/);
    expect(script).not.toMatch(/\[result\] .*(outside|inside|dirt|knees|corner|down the middle)/i);
  });
});

describe("a loaded game", () => {
  const resume = (balls: number) => {
    const { game } = aired[0];
    const event = game.events.find((e) => e.kind === "pitch" && e.inning === 2)!;
    const presented = { ...event.before, balls, strikes: 0 };
    const writer = createCommentaryWriter();
    writer.reset(presented);
    return writer.write({
      beat: "welcome",
      event,
      presented,
      available: 14,
      style: "television",
      significance: 0,
    });
  };

  it("carries on in the middle of an at-bat without a word", () => {
    expect(resume(1)).toEqual([]);
  });

  it("introduces the next batter, and nobody says hello again", () => {
    const said = resume(0).map((l) => l.text);
    expect(said.length).toBeGreaterThan(0);
    expect(said.join(" ")).not.toMatch(/welcome|we're back|everybody|brannigan/i);
  });
});

describe("when time is short", () => {
  it("always opens with the welcome itself, never with the answer to it", () => {
    const { game, initial } = aired[0];
    for (let available = 0; available <= 14; available += 0.5) {
      const writer = createCommentaryWriter();
      writer.reset(initial);
      const lines = writer.write({
        beat: "welcome",
        event: game.events[0],
        presented: initial,
        available,
        style: "television",
        significance: 0,
      });
      expect(lines[0]?.speaker).toBe("play_by_play");
      expect(lines[0].reply).toBeUndefined();
    }
  });

  it("loses a whole exchange along with its opening remark", () => {
    const say = (text: string, priority: number, reply?: boolean) =>
      ({ speaker: "color", energy: "calm", text, priority, reply }) as const;
    const long = say("This is a remark that goes on for a good deal longer than there is time.", 2);
    const kept = fitToTime([long, say("Ha!", 4, true), say("So.", 4, true), say("Ball.", 6)], 3);
    expect(kept.map((l) => l.text)).toEqual(["Ball."]);
  });
});

describe("calls made once the play is over", () => {
  it("tells what happened, not what is about to", () => {
    const soon =
      /here comes the runner|on the way|is going to|going to be|still rolling|is coming/i;
    const over = [...Object.values(RES.RESULT).flat(), ...RES.WALK_OFF, ...RES.STEAL.safe];
    expect(over.filter((words) => soon.test(words))).toEqual([]);
  });

  it("runs on to the place without a comma, which the recorded voice makes a stop", () => {
    const banks = [...Object.values(CONTACT), ...Object.values(RES.RESULT)].flat();
    expect(banks.filter((words) => /, \{toward/.test(words))).toEqual([]);
  });
});

it("says a or an as the word after it asks for", () => {
  const swings = (pitch: string) => fill("Swings at a {pitch}. A {pitch}!", { pitch });
  expect(swings("slider")).toBe("Swings at a slider. A slider!");
  expect(swings("off-speed pitch")).toBe("Swings at an off-speed pitch. An off-speed pitch!");
});
