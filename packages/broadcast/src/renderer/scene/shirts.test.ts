import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import { expect, it } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import { filmGame } from "../../regressions/games.testHelper";
import type { PlayScript } from "../../timeline/playScript";
import { squadOf } from "./rosters";
import { Shirts } from "./shirts";

const named = (state: State): State => ({
  ...state,
  playerOverrides: [0, 1].map((team) =>
    Object.fromEntries(
      squadOf(state, team as 0 | 1).map((id, i) => [id, { nickname: `Sam Player${i}` }]),
    ),
  ) as State["playerOverrides"],
});
const track = (role: ActorTrack["role"], team: 0 | 1 | null, playerId: string | null = null) =>
  ({ role, team, playerId }) as ActorTrack;
const during = (before: State, after = before) => ({ event: { before, after } }) as PlayScript;

it("offers fans every player's on-field name and number", () => {
  const game = named(makeMatchupState());
  const shirts = new Shirts({ [game.teams[0]]: { [squadOf(game, 0)[0]!]: 7 } });
  for (const team of [0, 1] as const) {
    const replicas = shirts.fanShirts(game, team);
    expect(replicas).toHaveLength(squadOf(game, team).length);
    for (const id of squadOf(game, team)) {
      const worn = shirts.wornBy(track("batter", team, id), during(game));
      expect(replicas).toContainEqual({ name: worn.jerseyName, number: Number(worn.jerseyNumber) });
    }
  }
});

/** Reported: "do the coaches have names? They seem to be the only people without names on shirts." */
it("puts a name and number on both coaches and everyone else in the dugout", () => {
  const script = during(named(makeMatchupState()));
  for (const team of [0, 1] as const) {
    const shirts = new Shirts();
    const roles = [
      "coach_first",
      "coach_third",
      ...[4, 5, 6, 7].map((i) => `bench_${team * 8 + i}`),
    ];
    const worn = roles.map((role) =>
      shirts.wornBy(track(role as ActorTrack["role"], team), script),
    );
    for (const { jerseyName, jerseyNumber } of worn) {
      expect(jerseyName).toMatch(/^[A-Z]{3,}$/);
      expect(Number(jerseyNumber)).toBeGreaterThanOrEqual(70);
    }
    expect(new Set(worn.map(({ jerseyName }) => jerseyName)).size).toBe(roles.length);
    expect(new Set(worn.map(({ jerseyNumber }) => jerseyNumber)).size).toBe(roles.length);
  }
});

it("keeps a team's coaches at home and on the road", () => {
  const home = during(named(makeMatchupState("Harbor Kites", "Mesa Foxes")));
  const road = during(named(makeMatchupState("Mesa Foxes", "Harbor Kites")));
  expect(new Shirts().wornBy(track("coach_third", 1), home)).toEqual(
    new Shirts().wornBy(track("coach_third", 0), road),
  );
});

/** Reported: teammates with the same number. */
it("never shows two people of one team in the same number in a complete game", () => {
  const shirts = new Shirts();
  const wearers = new Map<string, string>();
  for (const script of filmGame(11))
    for (const actor of script.actors) {
      if (actor.team === null) continue;
      const { jerseyNumber } = shirts.wornBy(actor, script);
      const shirt = `${actor.team} #${jerseyNumber}`;
      const person = actor.playerId ?? actor.role;
      expect(jerseyNumber).toMatch(/^\d{1,2}$/);
      expect(wearers.get(shirt) ?? person).toBe(person);
      wearers.set(shirt, person);
    }
  expect(wearers.size).toBeGreaterThan(24);
}, 300_000);

it("shows the numbers saved with the players, and works around them", () => {
  const state = named(makeMatchupState());
  const [first, second] = state.lineupOrder[0];
  const own = new Shirts().wornBy(track("batter", 0, second), during(state)).jerseyNumber;
  const shirts = new Shirts({ [state.teams[0]]: { [first]: Number(own) } });
  expect(shirts.wornBy(track("batter", 0, first), during(state)).jerseyNumber).toBe(own);
  expect(shirts.wornBy(track("batter", 0, second), during(state)).jerseyNumber).not.toBe(own);
});

it("gives a runner an old save can't name a number nobody else has", () => {
  const state = named(makeMatchupState());
  const shirts = new Shirts();
  const { jerseyName, jerseyNumber } = shirts.wornBy(track("runner_1", 0), during(state));
  expect(jerseyName).toBe("");
  const others = squadOf(state, 0).map(
    (id) => shirts.wornBy(track("batter", 0, id), during(state)).jerseyNumber,
  );
  expect(others).not.toContain(jerseyNumber);
});

it("keeps someone who turns up late out of a coach's number", () => {
  const state = named(makeMatchupState());
  const coach = track("coach_third", 0);
  const { jerseyNumber } = new Shirts().wornBy(coach, during(state));
  const shirts = new Shirts({ [state.teams[0]]: { late: Number(jerseyNumber) } });
  expect(shirts.wornBy(coach, during(state)).jerseyNumber).toBe(jerseyNumber);
  expect(shirts.wornBy(track("batter", 0, "late"), during(state)).jerseyNumber).not.toBe(
    jerseyNumber,
  );
});

it("leaves umpires' backs empty", () => {
  expect(new Shirts().wornBy(track("ump_plate", null), during(makeMatchupState()))).toEqual({
    jerseyName: "",
    jerseyNumber: "",
  });
});
