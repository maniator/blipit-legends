import type { EyesChoice } from "@blipit/scene3d/renderer/eyes/roles";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { eyesFor, isPlaying } from "../components/eyesOptions";
import { useStandIn } from "./useStandIn";

const { final } = playGame(5);
const batter: EyesChoice = { kind: "role", role: "batter" };
const [first, second, third] = ["one", "two", "three"];

/** The game with this player batting third for the visitors. */
const playing = (id: string, game: string): State => {
  const order = [...final.lineupOrder[0]];
  order[2] = id;
  return { ...final, gameInstanceId: game, lineupOrder: [order, final.lineupOrder[1]] };
};
const change = (outId: string, inId: string, game: string, kind = "pinch_hitter") =>
  ({ kind, team: 0, outId, inId, before: { gameInstanceId: game } }) as PlayEvent;
const eyes = (id: string): EyesChoice => ({ kind: "player", team: 0, id });

const shownFor = (state: State, events: PlayEvent[], choice: EyesChoice | null) =>
  renderHook(() => useStandIn(state, events, choice)).result.current;

describe("when a player is replaced", () => {
  it("waits until the viewer has seen it, then goes on with the new one", () => {
    const events = [change(first!, second!, "a")];
    expect(shownFor(playing(first!, "a"), events, eyes(first!))).toEqual(eyes(first!));
    expect(shownFor(playing(second!, "a"), events, eyes(first!))).toEqual(eyes(second!));
  });

  it("goes on through several changes at once, and after a look at the Classic view", () => {
    const events = [change(first!, second!, "b"), change(second!, third!, "b", "pinch_runner")];
    expect(shownFor(playing(third!, "b"), events, eyes(first!))).toEqual(eyes(third!));
    // The events are long gone from the list by now.
    expect(shownFor(playing(third!, "b"), [], eyes(first!))).toEqual(eyes(third!));
  });

  it("does not take changes from one game to another", () => {
    shownFor(playing(second!, "c"), [change(first!, second!, "c")], eyes(first!));
    expect(shownFor(playing(second!, "d"), [], eyes(first!))).toEqual(batter);
  });

  it("shows the batter when nobody knows who came in, and leaves positions alone", () => {
    expect(shownFor(playing(third!, "e"), [], eyes(first!))).toEqual(batter);
    expect(shownFor(playing(third!, "e"), [], null)).toEqual(batter);
    const catcher: EyesChoice = { kind: "role", role: "C" };
    expect(shownFor(playing(third!, "e"), [], catcher)).toEqual(catcher);
  });

  it("does not go round in circles after a save is loaded again", () => {
    const events = [change(first!, second!, "f"), change(second!, first!, "f")];
    expect(shownFor(playing(third!, "f"), events, eyes(first!))).toEqual(batter);
  });
});

it("counts only people who are in the game", () => {
  expect(isPlaying(playing(first!, "g"), eyes(first!))).toBe(true);
  expect(isPlaying(final, eyes("nobody"))).toBe(false);
  expect(eyesFor(final, eyes("nobody"))).toEqual(batter);
});
