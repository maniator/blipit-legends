import { expect, it } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import { rostersOf } from "./rosters";

it("lists everyone once, with the defense and the next hitters needed first", () => {
  const state = makeMatchupState();
  const [away, home] = rostersOf(state);
  for (const { everyone, playing } of [away, home]) {
    expect(new Set(everyone).size).toBe(everyone.length);
    expect(everyone).toEqual(expect.arrayContaining([...playing]));
  }
  expect(home.playing).toHaveLength(9);
  expect(away.playing).toEqual(
    state.lineupOrder[0].slice(0, 3).map((id) => `${state.teams[0]}:${id}`),
  );
  const bench = `${state.teams[1]}:${state.rosterBench[1][0]}`;
  expect(home.everyone).toContain(bench);
});

it("remembers who has left the game, so that nobody inherits their face", () => {
  const state = makeMatchupState();
  const before = new Set(rostersOf(state)[0].everyone);
  const [out, ...rest] = state.lineupOrder[0];
  const [into, ...bench] = state.rosterBench[0];
  const after = rostersOf({
    ...state,
    lineupOrder: [[into, ...rest], state.lineupOrder[1]],
    rosterBench: [bench, state.rosterBench[1]],
    substitutedOut: [[out], []],
  });
  expect(new Set(after[0].everyone)).toEqual(before);
});

it("wants runners already on base in the first picture, for games that are resumed", () => {
  const state = makeMatchupState();
  const runner = state.lineupOrder[0][7];
  const [away] = rostersOf({ ...state, baseRunnerIds: [null, runner, null] });
  expect(away.playing).toContain(`${state.teams[0]}:${runner}`);
});
