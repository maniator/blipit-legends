import { buildPregame, RUNDOWN } from "@feat/broadcast/timeline/pregame";
import type { BoothBeat } from "@feat/broadcast/timeline/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { describe, expect, it } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import type { ClipLibrary } from "../recorded/library";
import { keyOf, sentencesOf } from "../recorded/library";
import { makeNamedMatchup } from "../testing/transcript";
import type { CommentaryStyle } from "../types";
import { canReadLineups, createCommentaryWriter } from "./index";
import { surname } from "./names";
import { secondsFor } from "./words";

const plan = RUNDOWN.realistic;
const TIME: Partial<Record<BoothBeat, number>> = {
  welcome: plan.starters! - plan.welcome,
  starters: plan.away! - plan.starters!,
  lineup_away: plan.home! - plan.away!,
  lineup_home: plan.clear - plan.home!,
};
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

const introduce = (state: State, style: CommentaryStyle = "television", library?: ClipLibrary) => {
  const writer = createCommentaryWriter(undefined, library);
  writer.reset(state);
  const say = (beat: BoothBeat, available = TIME[beat] ?? 9) =>
    writer.write({
      beat,
      event: { kind: "session", seq: 0, before: state, after: state, inning: 1, battingTeam: 0 },
      presented: state,
      available,
      style,
      significance: 0,
    });
  return { say, writer };
};
const surnames = (state: State, team: 0 | 1) =>
  state.lineupOrder[team].map((id) => surname(state.playerOverrides[team][id]!.nickname!));

describe("the introductions", () => {
  it.each(["television", "radio"] as const)("fit the time they get on %s", (style) => {
    for (const seed of SEEDS) {
      const state = makeNamedMatchup(seed);
      const { say } = introduce(state, style);
      for (const beat of ["welcome", "starters", "lineup_away", "lineup_home"] as const) {
        const lines = say(beat);
        expect(lines.length).toBeGreaterThan(0);
        expect(secondsFor(lines)).toBeLessThanOrEqual(TIME[beat]!);
      }
    }
  });

  it("name both starting pitchers, and do not introduce one again before the first pitch", () => {
    for (const seed of SEEDS) {
      const state = makeNamedMatchup(seed);
      const { say, writer } = introduce(state);
      const said = say("starters")
        .map(({ text }) => text)
        .join(" ");
      const names = ([0, 1] as const).map((team) =>
        surname(state.playerOverrides[team][state.rosterPitchers[team][0]]!.nickname!),
      );
      for (const name of names) expect(said).toContain(name);
      writer.aired!("starters");
      const next = say("matchup").map(({ text }) => text);
      expect(next.join(" ")).not.toMatch(/makes the start|gets the ball|On the mound for/);
    }
  });

  it("leave the starter for the first hitter when they were skipped before anybody named him", () => {
    const state = makeNamedMatchup(1);
    const { say } = introduce(state);
    say("starters");
    const pitcher = surname(state.playerOverrides[1][state.rosterPitchers[1][0]]!.nickname!);
    expect(say("matchup")[0].text).toContain(pitcher);
  });

  it("turn over with the cards, give or take a few words", () => {
    const { boards } = buildPregame(
      { kind: "session", seq: 0, before: makeNamedMatchup(1) } as PlayEvent,
      { pacing: "realistic" },
    );
    const turns = [1, 2].map(
      (page) =>
        boards!.find(({ board }) => board?.kind === "lineup" && board.page === page)!.t -
        plan.away!,
    );
    for (const seed of SEEDS) {
      const lines = introduce(makeNamedMatchup(seed)).say("lineup_away");
      turns.forEach((turn, i) =>
        expect(Math.abs(secondsFor(lines.slice(0, i + 1)) - turn)).toBeLessThan(3),
      );
    }
  });

  it("read each batting order whole and in order, with positions for nearly every one", () => {
    let positions = 0;
    for (const seed of SEEDS) {
      const state = makeNamedMatchup(seed);
      const { say } = introduce(state);
      for (const team of [0, 1] as const) {
        const lines = say(team === 0 ? "lineup_away" : "lineup_home");
        expect(lines.filter(({ speaker }) => speaker === "play_by_play")).toHaveLength(3);
        const said = lines.map(({ text }) => text).join(" ");
        let at = 0;
        for (const name of surnames(state, team)) {
          at = said.indexOf(name, at);
          expect(at, `${name} in "${said}"`).toBeGreaterThan(-1);
          at += name.length;
        }
        if (said.includes("Leading off")) positions++;
      }
    }
    expect(positions / (SEEDS.length * 2)).toBeGreaterThan(0.9);
  });

  it("read nothing rather than half an order when there is no time", () => {
    expect(introduce(makeNamedMatchup(1)).say("lineup_away", 6)).toEqual([]);
  });

  it("do not read out an order without names", () => {
    expect(introduce(makeMatchupState()).say("lineup_away")).toEqual([]);
    const options = { style: "radio", seconds: 28 } as const;
    expect(canReadLineups(makeMatchupState(), options)).toBe(false);
    expect(canReadLineups(makeNamedMatchup(1), options)).toBe(true);
  });

  describe("with recorded announcers", () => {
    const recordedWith = (spoken: string[]): ClipLibrary => {
      const known = new Set(spoken.map(keyOf));
      const find = (_: string, text: string) => {
        const parts = sentencesOf(text).map(keyOf);
        return parts.every((part) => known.has(part)) ? parts : null;
      };
      return { covers: () => true, find } as unknown as ClipLibrary;
    };
    const POSITIONS = [
      "catcher",
      "first baseman",
      "second baseman",
      "third baseman",
      "shortstop",
      "left fielder",
      "center fielder",
      "right fielder",
      "designated hitter",
    ];
    const SPOTS = "second third fourth fifth sixth seventh eighth ninth".split(" ");
    const places = POSITIONS.flatMap((position) => [
      `Leading off, the ${position}.`,
      ...SPOTS.map((spot) => `Batting ${spot}, the ${position}.`),
    ]);
    const headings = ["the visitors", "the home team"].map(
      (team) => `Here's the batting order for ${team}.`,
    );

    it("put the order together from places and surnames", () => {
      const state = makeNamedMatchup(1);
      const names = surnames(state, 0);
      const { say } = introduce(
        state,
        "television",
        recordedWith([...headings, ...places, ...names]),
      );
      const lines = say("lineup_away");
      expect(lines).toHaveLength(3);
      expect(lines[0].text).toMatch(
        /^Here's the batting order for the visitors\. Leading off, the /,
      );
      expect(lines.flatMap(({ clips }) => clips)).toHaveLength(19);
    });

    it("give the place alone for a name nobody has recorded", () => {
      const state = makeNamedMatchup(1);
      const [unknown, ...names] = surnames(state, 0);
      const { say } = introduce(
        state,
        "television",
        recordedWith([...headings, ...places, ...names]),
      );
      const said = say("lineup_away").map(({ text }) => text);
      expect(said).toHaveLength(3);
      if (!names.includes(unknown)) expect(said.join(" ")).not.toContain(unknown);
      expect(said[0]).toMatch(/ Leading off, the [\w ]+\. Batting second/);
    });

    it("stay quiet until the words are recorded", () => {
      const { say } = introduce(makeNamedMatchup(1), "radio", recordedWith([]));
      expect(say("starters")).toEqual([]);
      expect(say("lineup_away")).toEqual([]);
      const recordings = recordedWith([]);
      expect(canReadLineups(makeNamedMatchup(1), { style: "radio", seconds: 28, recordings })).toBe(
        false,
      );
    });
  });
});
