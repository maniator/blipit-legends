import type { State } from "@feat/gameplay/context/index";
import type { PlayerCustomization } from "@feat/gameplay/context/playerTypes";
import { buildResolvedMods } from "@feat/gameplay/context/resolvePlayerMods";
import { generateRoster } from "@shared/utils/roster";
import { describe, expect, it } from "vitest";

import { makeState } from "@test/testHelpers";

import { physiqueOf } from "./physique";

const POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH", "SP", "RP"];
/** Every value a rating adjustment can have. */
const STEPS = [-20, -10, -5, 0, 5, 10, 20] as const;
const PEOPLE = Array.from({ length: 300 }, (_, i) => `pl_${i}`);

const stateWith = (players: Record<string, PlayerCustomization>): State =>
  makeState({
    playerOverrides: [{}, players],
    resolvedMods: [{}, buildResolvedMods(players)],
  });
const bodyOf = (id: string, player: PlayerCustomization) =>
  physiqueOf(stateWith({ [id]: player }), { team: 1, playerId: id, role: "batter" });
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const averageOf = (player: PlayerCustomization) => {
  const bodies = PEOPLE.map((id) => bodyOf(id, player));
  return {
    height: mean(bodies.map((b) => b.height)) * 183,
    lean: mean(bodies.map((b) => b.lean)),
    bulk: mean(bodies.map((b) => b.heavy + b.power - b.lean)),
  };
};

describe("physiqueOf", () => {
  it("gives a league big-league heights", () => {
    const heights = PEOPLE.map(
      (id, i) => bodyOf(id, { position: POSITIONS[i % POSITIONS.length] }).height * 183,
    );
    expect(mean(heights)).toBeGreaterThan(186);
    expect(mean(heights)).toBeLessThan(189.5);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(173);
    expect(Math.min(...heights)).toBeLessThan(178);
    expect(Math.max(...heights)).toBeGreaterThan(196);
    expect(Math.max(...heights)).toBeLessThanOrEqual(201);
  });

  it("leans on position, with exceptions", () => {
    const [first, second, center] = ["1B", "2B", "CF"].map((position) => averageOf({ position }));
    expect(first.height - second.height).toBeGreaterThan(5);
    expect(first.bulk).toBeGreaterThan(center.bulk + 0.3);
    const taller = PEOPLE.slice(1).filter(
      (id, i) =>
        bodyOf(id, { position: "2B" }).height > bodyOf(PEOPLE[i], { position: "1B" }).height,
    );
    expect(taller.length).toBeGreaterThan(PEOPLE.length * 0.03);
  });

  it("makes most of them athletic and only a few heavy", () => {
    const bodies = PEOPLE.flatMap((id) =>
      POSITIONS.map((position) => bodyOf(id, { position, powerMod: 5 })),
    );
    const share = (is: (body: (typeof bodies)[number]) => boolean) =>
      bodies.filter(is).length / bodies.length;
    expect(share(({ heavy }) => heavy > 0.3)).toBeLessThan(0.06);
    expect(share(({ heavy }) => heavy > 0.3)).toBeGreaterThan(0);
    expect(share(({ heavy }) => heavy < 0.1)).toBeGreaterThan(0.7);
  });

  it("leans on ratings", () => {
    const position = "LF";
    expect(averageOf({ position, powerMod: 20 }).bulk).toBeGreaterThan(
      averageOf({ position, powerMod: -20 }).bulk + 0.2,
    );
    expect(averageOf({ position, speedMod: 20 }).lean).toBeGreaterThan(
      averageOf({ position, speedMod: -20 }).lean + 0.1,
    );
    expect(averageOf({ position: "SP", velocityMod: 20 }).height).toBeGreaterThan(
      averageOf({ position: "SP", velocityMod: -20 }).height + 3,
    );
  });

  it("hardly changes anyone when a rating is edited one step", () => {
    for (const id of PEOPLE) {
      const position = "RF";
      for (const mod of ["powerMod", "speedMod", "velocityMod", "staminaMod"] as const)
        for (const [i, to] of STEPS.slice(1).entries()) {
          const was = bodyOf(id, { position, [mod]: STEPS[i] });
          const now = bodyOf(id, { position, [mod]: to });
          expect(Math.abs(now.height - was.height) * 183).toBeLessThan(1);
          for (const shape of ["heavy", "lean", "power"] as const)
            expect(Math.abs(now[shape] - was[shape])).toBeLessThan(0.2);
        }
    }
  });

  it("keeps every shape between 0 and 1", () => {
    const extremes = [-20, 20] as const;
    for (const id of PEOPLE)
      for (const powerMod of extremes)
        for (const speedMod of extremes) {
          const { heavy, lean, power } = bodyOf(id, { position: "DH", powerMod, speedMod });
          for (const amount of [heavy, lean, power]) {
            expect(amount).toBeGreaterThanOrEqual(0);
            expect(amount).toBeLessThanOrEqual(1);
          }
        }
  });

  it("knows the positions of stock teams and does not follow a player to a new one", () => {
    const { batters } = generateRoster("Yankees");
    const state = makeState({ teams: ["Mets", "Yankees"] });
    const moved = { ...state, lineupPositions: [[], ["DH", "C"]] } as unknown as State;
    const listed = stateWith({ [batters[1].id]: { position: "1B" } });
    const someone = { team: 1, playerId: batters[1].id, role: "batter" } as const;
    const body = physiqueOf(state, someone);
    expect(body).toEqual(physiqueOf(moved, someone));
    expect(body).toEqual(physiqueOf(listed, someone));
  });

  it("gives umpires and coaches a body too", () => {
    const bodies = [
      { team: null, playerId: null, role: "ump_plate" },
      { team: null, playerId: null, role: "ump_first" },
      { team: 0, playerId: null, role: "coach_first" },
      { team: 0, playerId: null, role: "coach_third" },
    ].map((who) => physiqueOf(makeState(), who as Parameters<typeof physiqueOf>[1]));
    expect(new Set(bodies.map((body) => body.height)).size).toBe(bodies.length);
    for (const { height, heavy } of bodies) {
      expect(height).toBeGreaterThan(0.94);
      expect(height).toBeLessThan(1.05);
      expect(heavy).toBeGreaterThan(0.3);
    }
  });
});
