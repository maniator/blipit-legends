import "fake-indexeddb/auto";

import { advance, createGame, keepUp, openSaved, saveGame, startRunning } from "@blipit/engine";
import { castFor } from "@blipit/broadcast/timeline/stage";
import { makeEngineGameStore } from "@feat/engineGames/storage/engineGameStore";
import { NEUTRAL_WEATHER } from "@feat/gameplay/context/ballInPlay";
import { AVERAGE_FIELDING, estimatedFielding } from "@shared/utils/fielding";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { describe, expect, it } from "vitest";

import { createTestDb } from "@test/helpers/db";
import { startNewEngineGame } from "@test/helpers/newEngine";

import { setupFrom } from "./teams";
import { restoreThrows, show } from "./view";


const state = startNewEngineGame().view();

describe("what the new engine is told before the first pitch", () => {
  it.each([
    ["out to center", 0, [0, -4.4704]],
    ["to the first-base side", 90, [4.4704, 0]],
    ["in from center", 180, [0, 4.4704]],
  ])("passes on a wind blowing %s", (_, windTowardDeg, [x, z]) => {
    const weather = { temperatureF: 77, windMph: 10, windTowardDeg };
    const { wind, celsius } = setupFrom({ ...state, weather }, 1).weather!;
    expect(wind[0]).toBeCloseTo(x);
    expect(wind[1]).toBeCloseTo(z);
    expect(celsius).toBeCloseTo(25);
  });

  it("leaves the weather out when the game has none", () => {
    expect(setupFrom({ ...state, weather: null }, 1)).not.toHaveProperty("weather");
    expect(setupFrom({ ...state, weather: NEUTRAL_WEATHER }, 1)).toHaveProperty("weather");
  });

  it("puts every pitcher in the bullpen except those with the role of a starter", () => {
    const team = structuredClone(state);
    const [, second, third, fourth] = team.rosterPitchers[0];
    const roles = { [second]: "SP", [third]: "RP", [fourth]: "SP/RP" } as const;
    for (const [id, pitchingRole] of Object.entries(roles))
      team.playerOverrides[0][id] = { ...team.playerOverrides[0][id], pitchingRole };
    const { bullpen } = setupFrom(team, 1).teams[0];
    expect(bullpen).not.toContain(second);
    expect(bullpen).toEqual(expect.arrayContaining([third, fourth]));
  });

  it("passes on how rested a pitcher is, and only a pitcher", () => {
    const rested = structuredClone(state);
    const home = rested.playerOverrides[1];
    const arm = rested.rosterPitchers[1][1];
    const batter = rested.lineupOrder[1][0];
    home[arm] = { ...home[arm], condition: 0.4, startsSoon: true };
    home[batter] = { ...home[batter], condition: 0.4 };
    expect(JSON.stringify(setupFrom(rested, 1)).match(/"condition":0.4/g)).toHaveLength(1);
    expect(setupFrom(rested, 1).teams[1].players[arm].startsSoon).toBe(true);
    expect(JSON.stringify(setupFrom(state, 1))).not.toContain("condition");
  });

  it("passes on the umpires", () => {
    const umpires = { plate: { name: "Pat" } } as unknown as typeof state.umpires;
    expect(setupFrom({ ...state, umpires }, 1).umpires).toBe(umpires);
  });

  it("uses the same throwing hand in the engine and on the field, independently of batting", () => {
    const game = structuredClone(state);
    const team = 1;
    const left = game.lineupOrder[team][1];
    const right = game.lineupOrder[team][4];
    game.lineupPositions[team][1] = "1B";
    game.lineupPositions[team][4] = "SS";
    game.playerOverrides[team][left] = {
      ...game.playerOverrides[team][left],
      throwingHand: "L",
    };
    game.playerOverrides[team][right] = {
      ...game.playerOverrides[team][right],
      throwingHand: "R",
    };
    game.handednessByTeam[team][left] = "R";
    game.handednessByTeam[team][right] = "L";
    const players = setupFrom(game, 1).teams[team].players;
    const cast = castFor(game);
    expect(players[left]).toMatchObject({ bats: "R", throws: "L" });
    expect(players[right]).toMatchObject({ bats: "L", throws: "R" });
    expect(cast.find((actor) => actor.role === "1B")).toMatchObject({
      playerId: left,
      side: "L",
      throws: "L",
    });
    expect(cast.find((actor) => actor.role === "SS")).toMatchObject({
      playerId: right,
      side: "R",
      throws: "R",
    });
  });

  it("defaults the fielding arm to the batting side, including old rosters", () => {
    const game = structuredClone(state);
    const ids = game.lineupOrder[1].slice(0, 3);
    game.handednessByTeam[1][ids[0]] = "L";
    game.handednessByTeam[1][ids[1]] = "R";
    game.handednessByTeam[1][ids[2]] = "S";
    for (const id of ids) delete game.playerOverrides[1][id].throwingHand;
    const players = setupFrom(game, 1).teams[1].players;
    expect(ids.map((id) => players[id].throws)).toEqual(["L", "R", "R"]);
    for (const actor of castFor(game)) {
      if (actor.team !== 1 || actor.role === "P" || !actor.playerId) continue;
      expect(players[actor.playerId].throws).toBe(actor.throws);
    }
  });

  it("uses the same automatic arm in the engine and broadcast", () => {
    const game = structuredClone(state);
    for (const player of Object.values(game.playerOverrides[1])) delete player.throwingHand;
    const players = setupFrom(game, 1).teams[1].players;
    for (const actor of castFor(game)) {
      if (actor.team !== 1 || actor.role === "P" || !actor.playerId) continue;
      expect(players[actor.playerId].throws).toBe(actor.throws);
    }
  });

  it("updates old saved fielders but keeps pitcher, switch-hitter, and recorded hands", () => {
    const game = structuredClone(state);
    const [left, switchHitter, recorded] = game.lineupOrder[1];
    const pitcher = game.rosterPitchers[1][game.activePitcherIdx[1]];
    const setup = setupFrom(game, 1);
    setup.teams[1].players[left].bats = "L";
    setup.teams[1].players[left].throws = "R";
    setup.teams[1].players[switchHitter].bats = "S";
    setup.teams[1].players[switchHitter].throws = "L";
    setup.teams[1].players[recorded].bats = "L";
    setup.teams[1].players[recorded].throws = "R";
    game.playerOverrides[1][recorded] = { ...game.playerOverrides[1][recorded], throwingHand: "R" };
    delete game.playerOverrides[1][left].throwingHand;
    delete game.playerOverrides[1][switchHitter].throwingHand;
    const before = startRunning(createGame(setup));
    const after = restoreThrows(game, before);
    expect(after.game.setup.teams[1].players[left].throws).toBe("L");
    expect(after.game.setup.teams[1].players[switchHitter].throws).toBe("L");
    expect(after.game.setup.teams[1].players[recorded].throws).toBe("R");
    expect(after.game.setup.teams[1].players[pitcher].throws).toBe(
      before.game.setup.teams[1].players[pitcher].throws,
    );
    expect(before.game.setup.teams[1].players[left].throws).toBe("R");
    expect(show(game, after).playerOverrides[1][left].throwingHand).toBe("L");
  });

  it("uses the saved engine's throwing arm even when a fielder changes positions", () => {
    const game = structuredClone(state);
    const team = 1;
    const id = game.lineupOrder[team][1];
    const setup = setupFrom(game, 1);
    setup.teams[team].players[id].throws = "L";
    game.playerOverrides[team][id] = { ...game.playerOverrides[team][id], throwingHand: "R" };
    const restored = show(game, startRunning(createGame(setup)));
    restored.lineupPositions[team][1] = "2B";
    expect(restored.playerOverrides[team][id].throwingHand).toBe("L");
    expect(castFor(restored).find((actor) => actor.playerId === id)).toMatchObject({
      role: "2B",
      throws: "L",
      side: "L",
    });
  });

  it("rates gloves around an average player, by the player's own estimate until one is set", () => {
    const [away, home] = state.playerOverrides;
    const rated = {
      ...state,
      playerOverrides: [{ ...away, A1: { ...away.A1, fielding: 75 } }, home],
    };
    const { players } = setupFrom(rated as typeof state, 1).teams[0];
    expect(players.A1.ratings.fielding).toBe((75 - AVERAGE_FIELDING) / 3);
    expect(players.A2.ratings.fielding).toBe((estimatedFielding("A2") - AVERAGE_FIELDING) / 3);
  });

  it("puts every other rating on the same scale, unrounded where the team has the numbers", () => {
    const [away, home] = state.playerOverrides;
    const stats = { contact: 38, power: 77, speed: 45, stamina: 54 };
    const rated = {
      ...state,
      playerOverrides: [{ ...away, A1: { ...away.A1, contactMod: -10, stats } }, home],
    };
    const { ratings } = setupFrom(rated as typeof state, 1).teams[0].players.A1;
    expect(ratings).toMatchObject({ contact: -4, power: 9, speed: 0, stamina: -2 });
  });

  it("reads a preset as points above 60 when that is all there is", () => {
    const { players } = setupFrom(state, 1).teams[0];
    expect(state.playerOverrides[0].A1).toMatchObject({ contactMod: -10 });
    expect(players.A1.ratings.contact).toBeCloseTo((60 - 10 - 50) / 3);
  });

  it("applies small independent, bounded height and weight tradeoffs to hitters and pitchers", () => {
    const team = structuredClone(state);
    const batter = team.lineupOrder[0][0];
    const pitcher = team.rosterPitchers[0][0];
    const original = setupFrom(team, 1).teams[0].players;
    team.playerOverrides[0][batter] = {
      ...team.playerOverrides[0][batter],
      physical: { heightCm: 200 },
    };
    team.playerOverrides[0][pitcher] = {
      ...team.playerOverrides[0][pitcher],
      physical: { weightKg: 115 },
    };
    const players = setupFrom(team, 1).teams[0].players;
    expect(players[batter].ratings.power - original[batter].ratings.power).toBeCloseTo(0.5);
    expect(players[batter].ratings.speed - original[batter].ratings.speed).toBeCloseTo(-0.5);
    expect(players[pitcher].ratings.power - original[pitcher].ratings.power).toBeCloseTo(1);
    expect(players[pitcher].ratings.speed - original[pitcher].ratings.speed).toBeCloseTo(-1);
    expect(players[pitcher].ratings.velocity).toBe(original[pitcher].ratings.velocity);

    team.playerOverrides[0][batter].physical = { heightCm: 999, weightKg: -999 };
    const bounded = setupFrom(team, 1).teams[0].players[batter].ratings;
    expect(bounded.power - original[batter].ratings.power).toBeCloseTo(-0.5);
    expect(bounded.speed - original[batter].ratings.speed).toBeCloseTo(0.5);
    team.playerOverrides[0][batter].physical = { heightCm: NaN, weightKg: 100 };
    expect(setupFrom(team, 1).teams[0].players[batter].ratings.power).toBeCloseTo(
      original[batter].ratings.power + 0.4,
    );
    team.playerOverrides[0][batter].physical = { heightCm: NaN, weightKg: Infinity };
    expect(setupFrom(team, 1).teams[0].players[batter].ratings).toEqual(original[batter].ratings);
  });

  it("keeps the adjusted sheet across a save and deterministically plays on", () => {
    const team = structuredClone(state);
    for (const id of team.lineupOrder[0])
      team.playerOverrides[0][id] = {
        ...team.playerOverrides[0][id],
        physical: { heightCm: 200, weightKg: 115 },
      };
    const setup = setupFrom(team, 183);
    const first = startRunning(createGame(setup));
    const stepped = keepUp(first, advance(first.game, { until: "pitch" }));
    const saved = JSON.parse(JSON.stringify(saveGame(stepped)));
    const opened = openSaved(saved);
    expect(opened.ok).toBe(true);
    if (!opened.ok) throw new Error(opened.why);
    expect(opened.running.game.setup).toEqual(JSON.parse(JSON.stringify(setup)));
    const originalNext = advance(stepped.game, { until: "pitch" });
    expect(JSON.parse(JSON.stringify(advance(opened.running.game, { until: "pitch" })))).toEqual(
      JSON.parse(JSON.stringify(originalNext)),
    );
    expect(advance(createGame(setup), { until: "pitch" })).toEqual(
      advance(createGame(setup), { until: "pitch" }),
    );
  });

  it("continues an existing game that has no physical measurements", () => {
    const running = startRunning(createGame(setupFrom(state, 183)));
    const before = keepUp(running, advance(running.game, { until: "pitch" }));
    const opened = openSaved(JSON.parse(JSON.stringify(saveGame(before))));
    expect(opened.ok).toBe(true);
    if (!opened.ok) throw new Error(opened.why);
    const changed = structuredClone(state);
    const id = changed.lineupOrder[0][0];
    changed.playerOverrides[0][id].physical = { heightCm: 200, weightKg: 115 };
    expect(setupFrom(changed, 183).teams[0].players[id].ratings).not.toEqual(
      opened.running.game.setup.teams[0].players[id].ratings,
    );
    expect(JSON.stringify(advance(opened.running.game, { until: "pitch" }))).toBe(
      JSON.stringify(advance(before.game, { until: "pitch" })),
    );
  });

  it("uses the measurements in play, with a reproducible seed", () => {
    const makeSetup = (heightCm: number, weightKg: number) => {
      const team = structuredClone(state);
      for (const side of [0, 1] as const)
        for (const id of team.lineupOrder[side])
          team.playerOverrides[side][id] = {
            ...team.playerOverrides[side][id],
            physical: { heightCm, weightKg },
          };
      return { ...setupFrom(team, 183), tracks: false };
    };
    const light = makeSetup(170, 65);
    const heavy = makeSetup(200, 115);
    const play = (setup: typeof light) => advance(createGame(setup), { until: "half" }).events;
    expect(play(light)).not.toEqual(play(heavy));
    expect(play(light)).toEqual(play(light));
  });

  it("persists adjusted ratings in the engine game store", async () => {
    const team = structuredClone(state);
    const id = team.lineupOrder[0][0];
    team.playerOverrides[0][id] = { ...team.playerOverrides[0][id], physical: { heightCm: 200 } };
    const running = startRunning(createGame(setupFrom(team, 183)));
    const db = await createTestDb(getRxStorageMemory());
    try {
      const store = makeEngineGameStore(async () => db);
      expect(await store.create({ running })).toBe(true);
      const next = keepUp(running, advance(running.game, { until: "pitch" }));
      expect((await store.keep(next)).stored).toBe(true);
      const opened = await store.open(running.game.setup.gameId);
      expect(opened.ok).toBe(true);
      if (!opened.ok) throw new Error(opened.why);
      expect(opened.running.game.setup.teams[0].players[id].ratings).toEqual(
        running.game.setup.teams[0].players[id].ratings,
      );
      expect(JSON.stringify(advance(opened.running.game, { until: "pitch" }))).toBe(
        JSON.stringify(advance(next.game, { until: "pitch" })),
      );
    } finally {
      await db.close();
    }
  });
});
