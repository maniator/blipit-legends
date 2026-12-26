import { summarizeGame } from "@feat/gameplay/sim/summarizeGame";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { getRngState, getSeed, reinitSeed, restoreRng } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import type { ExhibitionGameSetup } from "@storage/types";
import { makeNewEngineTeams, startNewEngineGame } from "@test/helpers/newEngine";

import { runNewEngineGameSim } from "./headless";

const teams = makeNewEngineTeams();
const setup: ExhibitionGameSetup & { seed: string } = {
  homeTeam: "home",
  awayTeam: "away",
  homeTeamLabel: "Hosts",
  awayTeamLabel: "Visitors",
  managedTeam: null,
  seed: "a1",
  seasonGameId: "sg_1",
  playerOverrides: {
    away: teams.playerOverrides[0],
    home: teams.playerOverrides[1],
    awayOrder: teams.lineupOrder[0],
    homeOrder: teams.lineupOrder[1],
    awayBench: teams.rosterBench[0],
    homeBench: teams.rosterBench[1],
    awayPitchers: teams.rosterPitchers[0],
    homePitchers: teams.rosterPitchers[1],
    awayHandedness: {},
    homeHandedness: {},
    startingPitcherIdx: [0, 0],
  },
};

describe("runNewEngineGameSim", () => {
  it("plays the game that somebody who watches it sees", async () => {
    reinitSeed(setup.seed);
    const watched = startNewEngineGame(getSeed()!, buildSetTeamsPayload(setup));
    watched.playOut();

    const { finalState, rngState } = (await runNewEngineGameSim({ setup }))!;
    expect(finalState).toEqual(watched.view());
    expect(rngState).toBeNull();

    const { teams: books } = watched.session().running.book;
    const { officialScore, hits, battingOrder } = summarizeGame(finalState);
    expect(hits).toEqual(books.map((team) => team.hits));
    expect(officialScore?.errors).toEqual(books.map((team) => team.errors));
    expect(battingOrder).toEqual(books.map((team) => team.order));
    const decided = (id = "") =>
      books.flatMap(({ pitchers }) => (pitchers[id] ? [pitchers[id].decision] : []));
    expect(decided(officialScore?.winnerId)).toEqual(["win"]);
    expect(decided(officialScore?.loserId)).toEqual(["loss"]);
  }, 60_000);

  it("says so when it can't play the teams", async () => {
    const nobody = { ...setup.playerOverrides, awayOrder: [] };
    expect(await runNewEngineGameSim({ setup: { ...setup, playerOverrides: nobody } })).toBeNull();
  });

  it("gives the page turns, and leaves the generator of a game on screen alone", async () => {
    reinitSeed("on screen");
    restoreRng(1234);
    let turns = 0;
    let isOver = false;
    const page = setInterval(() => turns++, 0);
    const game = runNewEngineGameSim({ setup }).then(() => (isOver = true));
    expect([isOver, getRngState()]).toEqual([false, 1234]);
    await game;
    clearInterval(page);
    expect(turns).toBeGreaterThan(3);
    expect(getRngState()).toBe(1234);
  }, 60_000);
});
