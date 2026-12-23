import { describe, expect, it, vi } from "vitest";

import { makeIdleEngine, WATCHING } from "@test/helpers/newEngine";
import { makeState } from "@test/testHelpers";

import type { NewEngine, NewGame } from "./newEngine";
import { applyChoices, throwPitch, withNewEngine } from "./newEngine";
import type { SimulationState } from "./playEvents";

const classicGame = makeState({ teams: ["classic", "classic"] });
const classic = vi.fn(
  (sim: SimulationState): SimulationState => ({ ...sim, game: { ...classicGame } }),
);
const idle = { game: makeState(), events: [], nextSeq: 1, newGame: null };
const started: NewGame = { view: makeState({ teams: ["new", "new"] }), notes: [] };
const setTeams = (newEngineSeed?: number) => ({ type: "setTeams", payload: { newEngineSeed } });

const engineWith = (change: Partial<NewEngine> = {}): NewEngine =>
  makeIdleEngine({ start: () => started, ...change });

describe("withNewEngine", () => {
  it("leaves a game that doesn't ask for the engine to the screens", () => {
    const start = vi.fn(() => started);
    const reduce = withNewEngine(classic, { current: engineWith({ start }) }, vi.fn());
    const sim = reduce(idle, setTeams());
    expect(start).not.toHaveBeenCalled();
    expect(sim).toMatchObject({ newGame: null, game: { teams: ["classic", "classic"] } });
    expect(reduce(sim, throwPitch(WATCHING))).toBe(sim);
    expect(reduce(sim, applyChoices(WATCHING))).toBe(sim);
  });

  it("starts the engine from the teams that the screens set, with the game's own seed", () => {
    const start = vi.fn(() => started);
    const reduce = withNewEngine(classic, { current: engineWith({ start }) }, vi.fn());
    const sim = reduce(idle, setTeams(0));
    expect(start).toHaveBeenCalledWith(classicGame, 0);
    expect(sim).toMatchObject({ newGame: started, game: started.view });
  });

  it("does not start the game when the engine is missing or cannot play the teams", () => {
    const broken = engineWith({
      start: () => {
        throw new Error("no catcher");
      },
    });
    const refused = withNewEngine(classic, { current: broken }, vi.fn())(idle, setTeams(7));
    expect(refused).toBe(idle);
    const missing = withNewEngine(classic, { current: null }, vi.fn())(idle, setTeams(7));
    expect(missing.newGame).toBeNull();
    expect(missing.game).toEqual(classicGame);
  });

  it("numbers the events, writes the lines, and changes nothing when nothing happened", () => {
    const next: NewGame = { view: makeState({ pitchKey: 5 }), notes: [] };
    const event = { kind: "shift" } as unknown as ReturnType<NewEngine["act"]>["events"][number];
    const act = vi.fn(() => ({ game: next, lines: ["One.", "Two."], events: [event, event] }));
    const log = vi.fn();
    const reduce = withNewEngine(classic, { current: engineWith({ act }) }, log);
    const sim = { ...idle, newGame: started, game: started.view, nextSeq: 4 };
    const after = reduce(sim, throwPitch(WATCHING));
    expect(log.mock.calls).toEqual([["One."], ["Two."]]);
    expect(after).toMatchObject({ newGame: next, game: next.view, nextSeq: 6 });
    expect(after.events.map(({ seq }) => seq)).toEqual([4, 5]);

    const still = withNewEngine(classic, { current: engineWith() }, log);
    expect(still(sim, { type: "skip_decision" })).toBe(sim);
  });

  it.each(["reset", "restore_game", "setTeams"])("hands %s back to the screens", (type) => {
    const act = vi.fn();
    const reduce = withNewEngine(classic, { current: engineWith({ act }) }, vi.fn());
    const sim = { ...idle, newGame: started, game: started.view };
    expect(reduce(sim, { type, payload: {} })).toMatchObject({ newGame: null });
    expect(act).not.toHaveBeenCalled();
  });
});
