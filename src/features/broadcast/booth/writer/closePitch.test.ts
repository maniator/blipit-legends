import { breakdownClip } from "@feat/broadcast/closePitch/breakdown";
import type { CloseLook, Impression } from "@feat/broadcast/closePitch/closeLook";
import { boothRequests } from "@feat/broadcast/hooks/boothRequests";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PlayEvent } from "@feat/gameplay/context/index";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { playNewEngineGame } from "@test/helpers/newEngineBroadcast";

import type { ClipLibrary } from "../recorded/library";
import type { Announcer, BoothLine, BoothRequest } from "../types";
import { createCommentaryWriter } from "./index";
import { CLOSE_PITCH_SENTENCES } from "./phrases/closePitches";
import { estimateSeconds, secondsFor } from "./words";

interface Said {
  request: BoothRequest;
  lines: BoothLine[];
}

const SEEDS = [1, 2, 3];
/** Each game twice: as television, with the replays, and as radio, which has none. */
let shown: Said[][];
let heard: Said[][];
let requests: { tv: BoothRequest[]; radio: BoothRequest[] }[];

const requestsOf = (events: PlayEvent[]) => {
  const tv: BoothRequest[] = [];
  const radio: BoothRequest[] = [];
  let stage: Stage | null = null;
  for (const event of events) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    const breakdown = breakdownClip(script, "realistic");
    tv.push(...boothRequests(script, { style: "television", rate: 1, breakdown }));
    radio.push(...boothRequests(script, { style: "radio", rate: 1 }));
  }
  return { tv, radio };
};

/** The words follow from the game's id, which is made up anew each time. These stay the same. */
const broadcast = (run: BoothRequest[], game: number, recordings?: ClipLibrary): Said[] => {
  const writer = createCommentaryWriter(undefined, recordings);
  writer.reset({ ...run[0].event.before, gameInstanceId: `game-${game}` });
  return run.map((request) => ({ request, lines: writer.write(request) }));
};

beforeAll(async () => {
  requests = [];
  for (const seed of SEEDS) requests.push(requestsOf(await playNewEngineGame(seed)));
  shown = requests.map(({ tv }, i) => broadcast(tv, SEEDS[i]));
  heard = requests.map(({ radio }, i) => broadcast(radio, SEEDS[i]));
}, 300_000);

const LISTED: Record<Announcer, Set<string>> = {
  play_by_play: new Set(CLOSE_PITCH_SENTENCES.play_by_play.map(({ text }) => text)),
  color: new Set(CLOSE_PITCH_SENTENCES.color.map(({ text }) => text)),
};
const isListed = ({ speaker, text }: BoothLine) => LISTED[speaker].has(text);
const onClosePitches = (game: Said[]) =>
  game.filter(({ request }) => request.beat === "breakdown" || request.beat === "verdict");
const listed = (game: Said[]) => game.flatMap(({ lines }) => lines.filter(isListed));

/** Only the picture can tell these. */
const TELLS =
  /caught the corner|knees|top of|off the plate|a little|good call|umpire|should have|never|shins|out of the zone|right call|argue|as close as|it's in there|got away|fooled everybody|nobody can hit|all the way|wrong|shows what|so much for|strike three|good eye|lucky/i;
/** What an opinion says it looked like. */
const LOOKED: Record<Impression, RegExp> = {
  strike: /a strike|good (from|to)|was there|in there/i,
  ball: /a ball|missed|missing|off to me/i,
  unsure: /either way|couldn't tell|too close|hate to|easier/i,
};
const sayAs = (speaker: Announcer, close: CloseLook) =>
  speaker === "color" ? close.jim : close.walt;

const agreesWithLook = ({ speaker, text }: BoothLine, close: CloseLook) => {
  for (const [impression, words] of Object.entries(LOOKED))
    if (words.test(text)) expect(`${text} ${sayAs(speaker, close)}`).toBe(`${text} ${impression}`);
};

const agreesWithPicture = (lines: BoothLine[], close: CloseLook, event: PitchEvent) => {
  const right = close.called === close.truth;
  const edge = ["inside", "outside"].includes(close.edge) ? "side" : close.edge;
  const claims: [RegExp, boolean][] = [
    [/caught the corner/, close.truth === "strike" && edge === "side"],
    [/at the knees/, close.truth === "strike" && edge === "low"],
    [/top of the zone/, close.truth === "strike" && edge === "high"],
    [/off the plate/, close.truth === "ball" && edge === "side"],
    [/little low|shins/, close.truth === "ball" && edge === "low"],
    [/little high|up out of/, close.truth === "ball" && edge === "high"],
    [/^It's in there|should have been a strike/, close.truth === "strike"],
    [/never got to|never a strike|ball all the way|been a ball/, close.truth === "ball"],
    [
      /Good call|umpire had it|right call|argue|beat us|strike three all|have to swing|good eye/,
      right,
    ],
    [
      /umpire missed|should have|got away|fooled everybody|missed it too|gets them all|tough way|lucky/,
      !right,
    ],
    [/strike three|have to swing|tough way/i, event.result === "strikeout"],
    [/good eye|lucky walk/, event.result === "walk"],
    [
      /never a strike|shins|well off|up out of|can hit|all the way|lay off|easy from/,
      close.about === "chase",
    ],
    [/better coming|Everybody chases|swung at it|fools everybody/, close.about === "chase"],
  ];
  for (const { speaker, text } of lines) {
    for (const [words, so] of claims)
      if (words.test(text)) expect([text, so]).toEqual([text, true]);
    const mine = sayAs(speaker, close);
    const theirs = sayAs(speaker === "color" ? "play_by_play" : "color", close);
    const own = /one wrong|had that wrong|eye doctor|shows what|my eyes|asked me|sit up here/i;
    if (own.test(text) || /You (win|had)/.test(text) || /missed it too/.test(text))
      expect([text, mine !== "unsure" && mine !== close.truth]).toEqual([text, true]);
    if (/You (win|had)/.test(text)) expect(theirs).toBe(close.truth);
    if (/what I had|take that one/.test(text)) expect(mine).toBe(close.truth);
    if (/still couldn't/.test(text)) expect(mine).toBe("unsure");
    if (/us both/.test(text)) expect([mine, theirs]).not.toContain(close.truth);
  }
};

const fits = ({ request, lines }: Said) =>
  expect(secondsFor(lines)).toBeLessThanOrEqual(request.available);

describe("close pitches over whole games", () => {
  it("shows some again, and talks over nearly all of them", () => {
    for (const game of shown) {
      const beats = onClosePitches(game);
      expect(beats.length).toBeGreaterThan(8);
      expect(beats.filter(({ lines }) => lines.length).length / beats.length).toBeGreaterThan(0.9);
    }
  });

  it("does not tell what the pitch was before the picture does", () => {
    for (const { request, lines } of [...shown, ...heard].flat()) {
      if (request.beat === "verdict") continue;
      for (const line of lines.filter(isListed)) {
        expect(line.text).not.toMatch(TELLS);
        agreesWithLook(line, request.close!);
      }
    }
  });

  it("agrees with the picture, the umpire and what they thought themselves", () => {
    for (const { request, lines } of shown.flat())
      if (request.beat === "verdict")
        agreesWithPicture(lines, request.close!, request.event as PitchEvent);
  });

  it("fits the time there is, and answers only what was said", () => {
    for (const said of shown.flatMap(onClosePitches)) {
      fits(said);
      said.lines.forEach((line, i) => expect(!!line.reply).toBe(i > 0));
    }
  });

  it("leaves the pitch to the replay when it is shown again", () => {
    const again = shown.flat().filter(({ request }) => request.close && request.shownAgain);
    expect(again.length).toBeGreaterThan(30);
    for (const { request, lines } of again) {
      if (request.beat === "aftermath") expect(lines).toEqual([]);
      if (request.beat === "result")
        expect(lines.map(({ text }) => text).join(" ")).not.toMatch(
          /miss(es|ed)\b(?! it)|corner|knees|outside|inside|\blow\b|high|in there|good|the call|dirt/i,
        );
    }
  });

  it("talks about the play as usual when the words for the replay are not on the device", () => {
    const lacking = {
      covers: () => true,
      find: (who: Announcer, text: string) => (LISTED[who].has(text) ? null : ["clip"]),
    } as unknown as ClipLibrary;
    const said = requests
      .flatMap(({ tv }, i) => broadcast(tv, SEEDS[i], lacking))
      .filter(({ request: r }) => r.beat === "aftermath" && r.close && r.shownAgain);
    expect(said.some(({ lines }) => lines.length > 0)).toBe(true);
  });

  it("never speaks of a replay or a picture where there is none", () => {
    for (const { request, lines } of heard.flat()) {
      expect(["breakdown", "verdict"]).not.toContain(request.beat);
      for (const { text } of lines.filter(isListed))
        expect(text).not.toMatch(/again|look at|another look|here it is|watch|slow/i);
    }
  });

  it("has a word on a good part of the others, not on most of them", () => {
    const close = [...shown, ...heard]
      .flat()
      .filter(({ request: r }) => r.beat === "result" && r.close && !r.shownAgain);
    const share = close.filter(({ lines }) => lines.some(isListed)).length / close.length;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.45);
  });

  it("seldom says the same thing twice in a game", () => {
    for (const game of [...shown, ...heard]) {
      const texts = listed(game).map(({ speaker, text }) => `${speaker}: ${text}`);
      // The longest of these games has 75 of these sentences, and about a quarter come twice.
      expect(new Set(texts).size / texts.length).toBeGreaterThan(0.7);
      texts.forEach((text, i) => expect(texts.slice(i + 1, i + 5)).not.toContain(text));
    }
  });

  it("names a place only when the pitch was there", () => {
    const places: [RegExp, (x: number, y: number) => boolean][] = [
      [/down the middle/i, (x, y) => Math.max(Math.abs(x), Math.abs(y)) < 0.5],
      [/just misses/i, (x, y) => Math.max(Math.abs(x), Math.abs(y)) > 1],
      [/got the corner|paints the corner|outside corner/i, (x) => Math.abs(x) > 0.7],
      [/\blow, |at the knees|swings over/i, (_, y) => y < -0.7],
      [/in the dirt/i, (_, y) => y < -2],
      [/too high|up high/i, (_, y) => y > 1],
      [/misses outside|just outside/i, (x) => Math.abs(x) > 1],
    ];
    const met = new Set<RegExp>();
    for (const { request, lines } of [...shown, ...heard].flat()) {
      const { event, beat } = request;
      if (beat !== "result" || event.kind !== "pitch" || !event.recorded) continue;
      const { x, y } = event.recorded.flight.spot;
      for (const { text } of lines)
        for (const [words, isSo] of places)
          if (words.test(text)) {
            met.add(words);
            expect([text, x, y, isSo(x, y)]).toEqual([text, x, y, true]);
          }
    }
    expect(met.size).toBeGreaterThanOrEqual(6);
  });

  it("says the same for the same game", () => {
    expect(broadcast(requests[0].tv, SEEDS[0])).toEqual(shown[0]);
  });

  /** Everything is recorded but the sentences about close pitches, except by `these`. */
  const recordedBy = (...these: Announcer[]): ClipLibrary => ({
    covers: () => true,
    find: (who, text) => (LISTED[who].has(text) && !these.includes(who) ? null : ["x.mp3"]),
    all: () => [],
    isName: () => false,
    list: "",
    ready: async () => {},
    lost: async () => {},
  });

  it("makes sense with only Walt recorded", () => {
    const who = "play_by_play";
    for (const { tv } of requests) {
      const replays = onClosePitches(broadcast(tv, SEEDS[0], recordedBy(who)));
      const talked = replays.filter(({ lines }) => lines.length > 0);
      expect(talked.length).toBeGreaterThan(replays.length * 0.8);
      for (const said of talked) {
        const { request, lines } = said;
        fits(said);
        expect(lines[0].reply).toBeFalsy();
        for (const { speaker, text } of lines) {
          expect(speaker).toBe(who);
          // Nobody else has said anything to refer to.
          expect(text).not.toMatch(/^You |us both/);
        }
        if (request.beat === "verdict")
          agreesWithPicture(lines, request.close!, request.event as PitchEvent);
      }
    }
  });

  it("keeps quiet, and the calls going, in a recorded game without these sentences", () => {
    const game = broadcast(requests[0].tv, SEEDS[0], recordedBy());
    expect(onClosePitches(game).flatMap(({ lines }) => lines)).toEqual([]);
    const calls = game.filter(({ request: r, lines }) => r.beat === "result" && lines.length);
    expect(calls.length).toBeGreaterThan(100);
  });
});

describe("every way a close pitch can go", () => {
  const VIEWS = ["strike", "ball", "unsure"] as const;
  const CALLS = ["strike", "ball"] as const;
  const EDGES = ["low", "high", "inside", "outside"] as const;

  const combinations = (event: PitchEvent): { event: PitchEvent; close: CloseLook }[] =>
    CALLS.flatMap((called) =>
      CALLS.flatMap((truth) =>
        EDGES.flatMap((edge) =>
          VIEWS.flatMap((walt) =>
            VIEWS.flatMap((jim) =>
              [null, called === "strike" ? "strikeout" : "walk"].flatMap((result) =>
                [0.02, 0.2, 0.45].map((off) => ({
                  event: { ...event, result } as PitchEvent,
                  close: {
                    level: "breakdown",
                    about: "call",
                    called,
                    truth,
                    edge,
                    off: truth === "ball" ? off : -off,
                    walt,
                    jim,
                  } as CloseLook,
                })),
              ),
            ),
          ),
        ),
      ),
    );
  const chases = (event: PitchEvent): { event: PitchEvent; close: CloseLook }[] =>
    EDGES.flatMap((edge) =>
      VIEWS.flatMap((walt) =>
        VIEWS.map((jim) => ({
          event: { ...event, result: "strikeout" } as PitchEvent,
          close: {
            level: "breakdown",
            about: "chase",
            called: "strike",
            truth: "ball",
            edge,
            off: 0.8,
            walt,
            jim,
          } as CloseLook,
        })),
      ),
    );

  it.each([
    ["realistic", 3, 4.2],
    ["brisk", 2, 3],
  ])("says what is so at the %s pace, in time", (_, before, hold) => {
    const pitch = requests[0].tv.find(({ close }) => close)!;
    const used = new Set<string>();
    const all = [...combinations(pitch.event as PitchEvent), ...chases(pitch.event as PitchEvent)];
    all.forEach(({ event, close }, i) => {
      const writer = createCommentaryWriter();
      writer.reset({ ...event.before, gameInstanceId: `game-${i}` });
      // More than one take, since the first is not the only thing they might say.
      for (let take = 0; take < 6; take++) {
        const base = { ...pitch, event, close, shownAgain: true };
        const first = { ...base, beat: "breakdown" as const, available: before };
        const second = { ...base, beat: "verdict" as const, available: hold };
        const guess = writer.write(first);
        const answer = writer.write(second);
        fits({ request: first, lines: guess });
        fits({ request: second, lines: answer });
        guess.forEach((line) => {
          expect(line.text).not.toMatch(TELLS);
          agreesWithLook(line, close);
        });
        agreesWithPicture(answer, close, event);
        expect(guess.length && answer.length).toBeGreaterThan(0);
        // Whoever was wrong says so, when there is time.
        const wrong = [close.walt, close.jim].filter((v) => v !== "unsure" && v !== close.truth);
        if (hold > 4 && wrong.length) expect(answer.length).toBe(2);
        [...guess, ...answer].forEach((line) => {
          expect(isListed(line)).toBe(true);
          used.add(`${line.speaker}: ${line.text}`);
        });
      }
    });
    // Nothing is recorded in vain.
    const everything = Object.entries(LISTED).flatMap(([who, texts]) =>
      [...texts].map((text) => `${who}: ${text}`),
    );
    if (hold > 4) expect(everything.filter((line) => !used.has(line))).toEqual([]);
  });
});

describe("the sentences to record", () => {
  const all = Object.values(CLOSE_PITCH_SENTENCES).flat();

  it("are few enough, one sentence each, and never twice on the list", () => {
    expect(all.length).toBeLessThanOrEqual(80);
    for (const list of Object.values(CLOSE_PITCH_SENTENCES))
      expect(new Set(list.map(({ text }) => text)).size).toBe(list.length);
    for (const { text } of all) {
      expect(text).toMatch(/^[A-Z][^.!?{}]*\.$/);
      expect(text).not.toMatch(/robot|challenge|review|\b(he|him|his|she|her)\b|spot\b/i);
      expect(estimateSeconds(text)).toBeLessThan(2.8);
    }
  });

  it("hold everything that is said about a close pitch", () => {
    for (const { lines } of shown.flatMap(onClosePitches))
      for (const line of lines) expect([line.text, isListed(line)]).toEqual([line.text, true]);
  });
});
