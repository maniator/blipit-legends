import type { PlayEvent } from "@feat/gameplay/context/index";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { makeState } from "@test/helpers/gameplay";

import { makeNamedMatchup, narrate } from "../testing/transcript";
import { createManagerMoves } from "./managerMoves";
import { MANAGER_STORY } from "./phrases/managerMoves";

const state = makeState({ baseLayout: [1, 0, 0] });
const base = { before: state, after: state, inning: 6, battingTeam: 0 as const };
const pitch = (seq: number, rest: Partial<PitchEvent>): PlayEvent => ({
  ...base,
  seq,
  kind: "pitch",
  batterId: "b1",
  pitcherId: "p1",
  pitchType: null,
  location: null,
  outcome: "in_play",
  swung: true,
  contact: null,
  result: "single",
  moves: [],
  outs: 0,
  runs: 0,
  endsHalf: false,
  endsGame: false,
  ...rest,
});
const scores = (playerId: string) => ({ playerId, from: 1 as const, to: "home" as const });

/** The stories told, play by play. */
const follow = (...events: PlayEvent[]) => {
  const moves = createManagerMoves();
  return events.map((event) => {
    moves.watched(event);
    return moves.story();
  });
};

describe("a move as the broadcast shows it", () => {
  it("is announced when it is revealed", () => {
    const initial = makeNamedMatchup(3);
    const before = narrate(playGame(3, initial).events.slice(0, 1), initial)[0].event.after;
    const [inId] = before.rosterBench[0];
    const outId = before.lineupOrder[0][0];
    const event: PlayEvent = {
      kind: "pinch_hitter",
      seq: 9,
      before,
      after: before,
      inning: 1,
      battingTeam: 0,
      team: 0,
      inId,
      outId,
    };
    const beats = narrate([event], before);
    expect(beats.find((b) => b.beat === "result")?.lines[0]?.speaker).toBe("play_by_play");
  });
});

it("calls a pinch runner a runner, never a hitter", () => {
  const initial = makeNamedMatchup(3);
  const said = playGame(3, initial)
    .events.filter(({ after }) => !after.gameOver)
    .map(({ after }, i) => {
      const team = after.atBat;
      const event: PlayEvent = {
        kind: "pinch_runner",
        seq: 100 + i,
        before: after,
        after,
        inning: after.inning,
        battingTeam: team,
        team,
        base: 0,
        inId: after.rosterBench[team][0],
        outId: after.lineupOrder[team][0],
      };
      const lines = narrate([event], after).find(({ beat }) => beat === "result")?.lines ?? [];
      return { inning: after.inning, words: lines.map(({ text }) => text).join(" ") };
    });
  // Nobody has sat "all game" in the second inning.
  const sat = said.filter(({ words }) => words.includes("You sit all game"));
  expect(sat.length).toBeGreaterThan(0);
  expect(Math.min(...sat.map(({ inning }) => inning))).toBeGreaterThanOrEqual(6);
  for (const { words } of said) {
    expect(words).toMatch(/pinch-run|will run|running for/);
    expect(words).not.toMatch(/pinch-hit|bat for|batting for/);
  }
});

describe("the manager's moves", () => {
  it("remembers a pinch-hitter only until that at-bat is over", () => {
    const sub: PlayEvent = {
      ...base,
      seq: 1,
      kind: "pinch_hitter",
      team: 0,
      inId: "b1",
      outId: "x",
    };
    expect(follow(sub, pitch(2, { result: null }), pitch(3, {}))).toEqual([
      null,
      null,
      "pinch_hitter_came_through",
    ]);
    expect(follow(sub, pitch(2, { result: "strikeout" }), pitch(3, {}))[2]).toBeNull();
  });

  it("follows the very runner who stole or was bunted over", () => {
    const steal: PlayEvent = {
      ...base,
      seq: 1,
      kind: "steal",
      batterId: "b1",
      pitcherId: "p1",
      success: true,
      moves: [{ playerId: "r1", from: 0, to: 1 }],
      outs: 0,
      runs: 0,
      endsHalf: false,
      endsGame: false,
    };
    const single = (runner: string) => pitch(2, { runs: 1, moves: [scores(runner)] });
    expect(follow(steal, single("r1"))[1]).toBe("steal_then_scored");
    expect(follow(steal, single("r2"))[1]).toBeNull();
    const bunt = pitch(1, {
      result: "sacrifice_bunt",
      moves: [{ playerId: "r1", from: 0, to: 1 }],
    });
    expect(follow(bunt, single("r1"))[1]).toBe("bunt_then_scored");
  });

  it("tells how an intentional walk and a new pitcher turned out", () => {
    const walk = pitch(1, { outcome: "intentional_walk", result: "walk" });
    expect(follow(walk, pitch(2, { runs: 2 }), pitch(3, { runs: 1 }))).toEqual([
      null,
      "walk_then_runs",
      null,
    ]);
    const end = pitch(2, { result: "strikeout", endsHalf: true });
    expect(follow(walk, end, pitch(3, { endsHalf: true }))).toEqual([
      null,
      "walk_then_escaped",
      null,
    ]);
    const change: PlayEvent = {
      ...base,
      seq: 1,
      kind: "pitching_change",
      team: 1,
      inId: "p1",
      outId: "p0",
    };
    expect(follow(change, end)[1]).toBe("new_pitcher_got_out_of_it");
    expect(follow(change, pitch(2, { runs: 1 }))[1]).toBe("new_pitcher_was_hit");
  });

  it("forgets a runner who has scored or been put out", () => {
    const steal: PlayEvent = {
      ...base,
      seq: 1,
      kind: "steal",
      batterId: "b1",
      pitcherId: "p1",
      success: true,
      moves: [{ playerId: "r1", from: 0, to: 1 }],
      outs: 0,
      runs: 0,
      endsHalf: false,
      endsGame: false,
    };
    const out = pitch(2, { moves: [{ playerId: "r1", from: 1, to: "out" }] });
    const later = pitch(3, { runs: 1, moves: [scores("r1")] });
    expect(follow(steal, out, later)[2]).toBeNull();
  });

  it("gives no credit to a bunt that moved nobody", () => {
    const bunt = pitch(1, {
      result: "sacrifice_bunt",
      moves: [{ playerId: "r1", from: 1, to: 1 }],
    });
    expect(follow(bunt, pitch(2, { runs: 1, moves: [scores("r1")] }))[1]).toBeNull();
  });

  it("comes up in real games, with an answer, and never twice the same way", () => {
    const answers = new Map(Object.values(MANAGER_STORY).flatMap((pairs) => pairs));
    let told = 0;
    for (let seed = 1; seed <= 6 || (told <= 5 && seed <= 20); seed++) {
      const initial = makeNamedMatchup(seed);
      const beats = narrate(playGame(seed, initial).events, initial);
      const facts = beats.flatMap(({ lines }) =>
        lines.flatMap((line, i) =>
          answers.has(line.text) ? [[line.text, lines[i + 1]?.text]] : [],
        ),
      );
      expect(new Set(facts.map(([fact]) => fact)).size).toBe(facts.length);
      facts.forEach(([fact, next]) => next && expect(next).toBe(answers.get(fact)));
      told += facts.length;
    }
    expect(told).toBeGreaterThan(5);
  });
});
