import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { Compiler, CompilerOptions, JsonFileHandler } from "inkjs/full";
import { beforeEach, describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { SpokenBeat } from "../../testing/transcript";
import { makeNamedMatchup, narrate } from "../../testing/transcript";
import { estimateSeconds } from "../words";
import type { BanterHistory } from "./history";
import { createDeviceHistory, createHistory } from "./history";
import { BANTER } from "./index";
import type { Exchange } from "./parse";
import { parseBanter } from "./parse";

const INK = import.meta.glob<string>("./*.ink", { query: "?raw", import: "default", eager: true });

const BY_ID = new Map(BANTER.map((e) => [e.id, e]));
const BY_OPENING = new Map(BANTER.map((e) => [e.lines[0].text, e.id]));
const seconds = (e: Exchange) => e.lines.reduce((t, l) => t + estimateSeconds(l.text), 0);

/** Exchanges heard in a game, in order. Openings with a player's name in them are left out. */
const conversations = (beats: SpokenBeat[]): string[] =>
  beats.flatMap((b) => b.lines.flatMap((l) => BY_OPENING.get(l.text) ?? []));

const listen = (seed: number, history?: BanterHistory) => {
  const initial: State = makeNamedMatchup(seed);
  const events: PlayEvent[] = playGame(seed, initial).events;
  return narrate(events, initial, { history });
};

describe("the banter script", () => {
  it("has enough to talk about, with no two exchanges sharing a name", () => {
    expect(BANTER.length).toBeGreaterThan(350);
    expect(BY_ID.size).toBe(BANTER.length);
    expect(BY_OPENING.size).toBe(BANTER.length);
  });

  it("fits the wait it was written for", () => {
    for (const e of BANTER)
      expect(seconds(e), e.id).toBeLessThan(e.slot === "pitch" ? 7.05 : 13.05);
  });

  it("is a conversation: they take turns", () => {
    for (const e of BANTER) {
      expect(e.lines.length, e.id).toBeGreaterThan(1);
      e.lines.slice(1).forEach((l, i) => expect(l.speaker, e.id).not.toBe(e.lines[i].speaker));
    }
  });

  it("points only at exchanges that exist, and never in a circle", () => {
    for (const e of BANTER) {
      for (const id of e.not) expect(BY_ID.has(id), `${e.id} not:${id}`).toBe(true);
      const seen = new Set<string>();
      for (let at: Exchange | undefined = e; at; at = at.after ? BY_ID.get(at.after) : undefined) {
        expect(seen.has(at.id), e.id).toBe(false);
        seen.add(at.id);
        if (at.after) expect(BY_ID.has(at.after), `${at.id} after:${at.after}`).toBe(true);
      }
    }
  });

  it("does not assume the pronouns of tonight's players", () => {
    for (const e of BANTER) {
      const text = e.lines.map((l) => l.text).join(" ");
      if (/\{(batter|pitcher)\}/.test(text)) expect(text).not.toMatch(/\b(he|him|his|she|her)\b/i);
    }
  });

  it.each([
    ["HAROLD: Hi.", /start with WALT: or JIM:/],
    ["WALT: {~Hi|Hello}.", /changes as it plays/],
    ["WALT: Hi. # furious", /not a mood/],
    ["", /nobody says anything/],
  ])("explains what is wrong with %j", (line, problem) => {
    const knot = `=== a ===\n# topic:b # slot:pitch # when:any\n${line}\n-> DONE`;
    expect(() => parseBanter(knot)).toThrow(problem);
  });

  it("reads comments in Windows checkouts the same as on the build server", () => {
    const knot =
      "// Heading\n=== a ===\n# topic:b # slot:pitch # when:any\nWALT: Hi. // Note\n-> DONE";
    expect(parseBanter(knot.replaceAll("\n", "\r\n"))).toEqual(parseBanter(knot));
  });

  it("explains a moment the game does not know", () => {
    const knot = "=== a ===\n# topic:b # slot:pitch # when:sometimes\nWALT: Hi.\n-> DONE";
    expect(() => parseBanter(knot)).toThrow(/"sometimes" is not a moment/);
  });
});

describe("as real ink", () => {
  const files = new JsonFileHandler(
    Object.fromEntries(
      Object.entries(INK).map(([path, text]) => [path.replace("./", ""), text] as const),
    ),
  );
  const compile = () =>
    new Compiler(INK["./banter.ink"], {
      ...new CompilerOptions(),
      fileHandler: files,
      errorHandler: (message: string) => {
        throw new Error(message);
      },
    }).Compile();

  it("plays in ink exactly what the game says", () => {
    const story = compile();
    story.variablesState.batter = "{batter}";
    story.variablesState.pitcher = "{pitcher}";
    for (const { id, lines } of BANTER) {
      story.ChoosePathString(id);
      const heard: string[] = [];
      while (story.canContinue) heard.push(story.Continue()!.trim());
      const written = lines.map((l) => `${l.speaker === "color" ? "JIM" : "WALT"}: ${l.text}`);
      expect(heard, id).toEqual(written);
    }
  });
});

describe("five games in a row", () => {
  const history = createHistory();
  const games = [1, 2, 3, 5, 6].map((seed) => conversations(listen(seed, history)));

  it("keeps them talking all game", () => {
    for (const game of games) expect(game.length).toBeGreaterThan(25);
  });

  it("never repeats a conversation within a game", () => {
    for (const game of games) expect(new Set(game).size).toBe(game.length);
  });

  it("feels like a new set each time", () => {
    // Callbacks may only be told after their opening, so a few return along with it.
    const repeated = games.slice(1).map((game, i) => {
      const before = new Set(games.slice(0, i + 1).flat());
      return game.filter((id) => before.has(id)).length / game.length;
    });
    expect(repeated.reduce((sum, share) => sum + share, 0) / repeated.length).toBeLessThan(0.2);
    expect(Math.max(...repeated)).toBeLessThan(0.3);
  });

  it("only picks up a thread that was started, and keeps clashing ones apart", () => {
    for (const game of games) {
      game.forEach((id, i) => {
        const { after, not } = BY_ID.get(id)!;
        if (
          after &&
          !/\{/.test(
            BY_ID.get(after)!
              .lines.map((l) => l.text)
              .join(),
          )
        )
          expect(game.slice(0, i), id).toContain(after);
        for (const other of not) expect(game, id).not.toContain(other);
      });
    }
  });
});

describe("what this device remembers", () => {
  beforeEach(() => localStorage.clear());

  it("does not start a rejoined game's conversations over", () => {
    const first = conversations(listen(7, createDeviceHistory()));
    const rejoined = conversations(listen(7, createDeviceHistory()));
    expect(rejoined.filter((id) => first.includes(id))).toEqual([]);
  });

  it("counts games since something was heard", () => {
    const history = createDeviceHistory();
    history.open("one");
    expect(history.gamesAgo("x")).toBeNull();
    history.heard("x");
    expect(history.gamesAgo("x")).toBe(0);
    history.open("two");
    history.heard("y");
    const later = createDeviceHistory();
    later.open("three");
    expect([later.gamesAgo("x"), later.gamesAgo("y")]).toEqual([2, 1]);
  });

  it("starts clean when the saved note is damaged", () => {
    localStorage.setItem("broadcastBanterHeard", '{"game":"many"}');
    const history = createDeviceHistory();
    history.open("one");
    expect(history.gamesAgo("x")).toBeNull();
  });
});
