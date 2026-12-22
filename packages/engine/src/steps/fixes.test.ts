import { describe, expect, it } from "vitest";

import type { Answer, Game, GameEvent, Order, Setup } from "../contract";
import { playerOf } from "../people";
import { keepUp, startRunning, workloads } from "../save";
import { playGame, problemsIn, testSetup } from "../testing";
import { stealChance } from "./forecast";
import { advance, createGame } from "./index";

/* One test for each bug that the reviews of the first version found. */

const seats: Order[] = [
  { do: "takeSeat", seat: { side: 0, role: "manager" } },
  { do: "takeSeat", seat: { side: 1, role: "manager" } },
];
const find = (
  want: (game: Game) => boolean,
  options: { orders?: Order[]; spread?: number; setup?: (seed: number) => Setup } = {},
): Game => {
  const { orders = [], spread = 0, setup = (seed) => testSetup(seed, { spread }) } = options;
  for (let seed = 1; seed < 200; seed++) {
    let game = createGame(setup(seed));
    let give = orders;
    while (game.phase.at !== "final") {
      if (want(game)) return game;
      const answer: Answer | undefined = game.open
        ? { question: game.open.id, by: "skip" }
        : undefined;
      game = advance(game, { orders: give, answer, until: "phase" }).game;
      give = [];
    }
  }
  throw new Error("Never came up");
};
const yes = (game: Game, value: unknown): Answer => ({
  question: game.open!.id,
  by: "person",
  value: value as never,
});
const asked = (kind: string, orders: Order[] = seats) =>
  find((g) => g.open?.kind === kind, {
    orders: [
      ...orders,
      ...([0, 1] as const).map(
        (side): Order => ({
          do: "settings",
          side,
          value: { stealAt: 0.4, pinchHitter: false, bunt: false },
        }),
      ),
    ],
  });
const types = (events: readonly GameEvent[]) => events.map((e) => e.type);
/** The same teams, with the pitchers batting ninth. */
const noDh = (seed: number): Setup => {
  const setup = testSetup(seed);
  const teams = setup.teams.map((team) => ({
    ...team,
    lineup: team.lineup.map((e) =>
      e.spot === "DH" ? ({ id: team.startingPitcher, spot: "P" } as const) : e,
    ),
  }));
  return { ...setup, teams: [teams[0]!, teams[1]!] };
};

describe("the chance of a steal", () => {
  it("counts every runner on base, and doesn't depend on what was worked out before", () => {
    const one = find(
      (g) => g.phase.at === "between" && g.now.bases[0] !== null && g.now.bases[2] === null,
    );
    const runner = one.now.bases[0]!.id;
    const other = one.now.teams[one.now.batting].batting.find((id) => id !== runner)!;
    const third = { id: other, pitcher: "x", earned: true };
    const two: Game = { ...one, now: { ...one.now, bases: [one.now.bases[0], null, third] } };
    const fresh = { ...two, setup: { ...two.setup } };
    stealChance(one, runner, 64);
    expect(stealChance(two, runner, 64)).toBe(stealChance(fresh, runner, 64));
  });
});

describe("an open prompt", () => {
  it("is asked again after the other team changes pitchers", () => {
    const game = asked("steal");
    const side = game.now.batting === 0 ? 1 : 0;
    const order: Order = {
      do: "changePitcher",
      side,
      in: game.now.teams[side].bullpen[0]!,
    };
    const next = advance(game, { orders: [order], until: "phase" });
    expect(next.events).toContainEqual(expect.objectContaining({ type: "changed", as: "pitch" }));
    expect(next.game.open?.kind).toBe("steal");
    expect(next.game.open?.id).not.toBe(game.open?.id);
  });

  it("is answered by the computer when the manager leaves", () => {
    const game = asked("count30");
    const seat = game.open!.seat;
    const next = advance(game, { orders: [{ do: "leaveSeat", seat }], until: "phase" });
    expect(next.events).toContainEqual(
      expect.objectContaining({ type: "decided", kind: "count30", by: "computer", value: "take" }),
    );
  });

  it("about a steal goes to the pinch runner, with a chance of their own", () => {
    const game = asked("steal");
    const { runner } = game.open!.context as { runner: string };
    const side = game.now.batting;
    const on = game.now.teams[side].bench[0]!;
    const swap: Order = { do: "substitute", side, out: runner, in: on };
    const next = advance(game, { orders: [swap], until: "phase" });
    expect(next.events).toContainEqual(expect.objectContaining({ type: "changed", as: "run" }));
    expect(next.game.now.bases.some((r) => r?.id === on)).toBe(true);
    expect(next.game.open?.context).toMatchObject({ runner: on });
    // Told to go and then replaced: the order was for the first runner.
    const going = advance(game, { answer: yes(game, "go"), until: "phase" }).game;
    const told: Game = { ...going, phase: { at: "between" } };
    const after = advance(told, { orders: [swap], until: "pitch" });
    expect(after.events.some((e) => e.type === "going" && e.runner === runner)).toBe(false);
  });
});

describe("the mound", () => {
  it("is for relievers only", () => {
    const { game } = advance(createGame(testSetup(1)), { until: "phase" });
    const { fielders, bench } = game.now.teams[1];
    const between: Game = { ...game, phase: { at: "between" } };
    const swap: Order = { do: "substitute", side: 1, out: fielders.P, in: bench[0]! };
    const { events } = advance(between, { orders: [swap], until: "phase" });
    expect(events).toContainEqual(
      expect.objectContaining({ type: "refused", reason: "notAPitcher" }),
    );
  });

  it("adds up with pitchers who bat, and even with nobody left in the bullpen", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const setup = noDh(seed);
      const bare = setup.teams.map((team) => ({ ...team, bullpen: [] }));
      for (const one of [setup, { ...setup, teams: [bare[0]!, bare[1]!] } as Setup]) {
        const { game, book } = playGame(one);
        expect(problemsIn(game, book)).toEqual([]);
        for (const list of workloads(book)) expect(list.pitches).toBeGreaterThan(0);
      }
    }
  });

  it("names the first one who throws as the starter", () => {
    const setup = testSetup(1);
    const on = setup.teams[1].bullpen[0]!;
    const { book } = playGame(setup, { first: [{ do: "changePitcher", side: 1, in: on }] });
    expect(workloads(book).find((w) => w.side === 1 && w.started)?.pitcher).toBe(on);
    expect(book.teams[1].mound).not.toContain(setup.teams[1].startingPitcher);
  });

  it("charges the runner of an extra inning to whoever throws its first pitch", () => {
    const game = find(
      (g) => g.now.inning === 10 && g.phase.at === "between" && g.now.asked.includes("half:fresh"),
      { orders: seats },
    );
    const side = game.now.batting === 0 ? 1 : 0;
    const on = game.now.teams[side].bullpen[0]!;
    const { game: next } = advance(game, {
      orders: [{ do: "changePitcher", side, in: on }],
      until: "phase",
    });
    expect(next.now.bases[1]?.pitcher).toBe(on);
  });

  it("goes with the run when a pitcher on base is replaced", () => {
    const game = find(
      (g) => {
        const { P } = g.now.teams[g.now.batting].fielders;
        return g.phase.at === "between" && !g.open && g.now.bases.some((r) => r?.id === P);
      },
      { setup: noDh, orders: seats },
    );
    const side = game.now.batting;
    const on = game.now.teams[side].bullpen[0]!;
    const out = game.now.teams[side].fielders.P;
    const { game: next } = advance(game, {
      orders: [{ do: "changePitcher", side, in: on }],
      until: "phase",
    });
    const ids = next.now.bases.map((r) => r?.id);
    expect(ids).toContain(on);
    expect(ids).not.toContain(out);
  });
});

describe("orders", () => {
  it("that wait when the game ends are refused, not lost", () => {
    let game = createGame(testSetup(1));
    let before = game;
    while (game.phase.at !== "final") {
      before = game;
      game = advance(game, { until: "phase" }).game;
    }
    expect(before.phase.at).toBe("dead");
    const order: Order = { do: "strategy", side: 0, value: "power" };
    const { events } = advance(before, { orders: [order], until: "final" });
    expect(events).toContainEqual(expect.objectContaining({ type: "refused", order }));
  });

  it("with nonsense in them are refused", () => {
    const { game } = advance(createGame(testSetup(1)), { until: "phase" });
    const id = game.now.teams[1].fielders.CF;
    const bad = [
      { do: "strategy", side: 0, value: "wild" },
      { do: "shift", side: 0, on: "yes" },
      { do: "settings", side: 0, value: { stealAt: Number.NaN } },
      { do: "settings", side: 0, value: { luck: 1 } },
      { do: "run", side: 0, id, intent: { do: "fly" } },
      { do: "field", side: 1, id, intent: { do: "go", to: [Number.NaN, 0] } },
      { do: "field", side: 1, id, intent: { do: "cover", bag: 0 } },
      { do: "field", side: 1, id, intent: { do: "throw", to: "nobody" } },
      { do: "field", side: 1, id, intent: { do: "dance" } },
    ] as unknown as Order[];
    for (const order of bad) {
      const { events } = advance(game, { orders: [order], until: "tick" });
      expect(events[0]).toMatchObject({ type: "refused", reason: "notAnOption" });
    }
  });

  it("for one batter don't pass to the next one", () => {
    const game = find((g) => g.phase.at === "between" && g.now.inning === 1 && !g.open, {
      orders: seats,
    });
    const styled: Game = { ...game, now: { ...game.now, style: "power" } };
    const team = game.now.teams[game.now.batting];
    const swap: Order = {
      do: "substitute",
      side: game.now.batting,
      out: team.batting[team.up]!,
      in: team.bench[0]!,
    };
    expect(advance(styled, { orders: [swap], until: "phase" }).game.now.style).toBeNull();
  });
});

describe("a runner with both bags beside them taken", () => {
  it("is tagged out instead of everyone waiting for the time limit", () => {
    const { events } = advance(createGame(testSetup(560)), { until: "final" });
    expect(types(events)).not.toContain("stopped");
  });
});

describe("a person at bat", () => {
  it("is asked even when the manager signals a bunt, and may bunt or not", () => {
    const start = find((g) => g.phase.at === "set" && g.now.bases[0] !== null);
    const side = start.now.batting;
    const team = start.now.teams[side];
    const seat = { side, role: "player", id: team.batting[team.up]! } as const;
    const signed: Game = { ...start, now: { ...start.now, order: "bunt", going: null } };
    const { game } = advance(signed, { orders: [{ do: "takeSeat", seat }], until: "pitch" });
    expect(game.open).toMatchObject({ kind: "swing", context: { sign: "bunt" } });
    const bunted = advance(game, { answer: yes(game, { swing: "bunt" }), until: "phase" }).game;
    expect(bunted.phase).toMatchObject({ at: "plate", bunt: true });
    const took = advance(game, { answer: yes(game, { swing: false }), until: "phase" }).game;
    expect(took.phase).toMatchObject({ at: "plate", bunt: false });
  });
});

describe("a ruling", () => {
  it("keeps the pitch and the call, and announces a strikeout only once it stands", () => {
    const game = find(
      ({ phase }) => phase.at === "dead" && !phase.play && phase.ruling.batter === "strikeout",
    );
    expect(game.phase.at === "dead" && game.phase.pitch).toMatchObject({
      call: expect.any(String),
      correct: expect.any(Boolean),
    });
    expect(types(advance(game, { until: "phase" }).events)).toContain("out");
  });
});

describe("a team sheet", () => {
  const setup = testSetup(1);
  const [away, home] = setup.teams;
  const change = (team: Partial<typeof away>) => () =>
    createGame({ ...setup, teams: [{ ...away, ...team }, home] });
  const lineup = (spot: string, id: string) =>
    away.lineup.map((e) => (e.spot === spot ? { ...e, id } : e));

  it("is refused when someone is missing a rating, listed twice or in two places", () => {
    const cf = away.lineup.find((e) => e.spot === "CF")!.id;
    const player = playerOf(setup, 0, cf);
    const ratings = { ...player.ratings, speed: Number.NaN };
    expect(change({ players: { ...away.players, [cf]: { ...player, ratings } } })).toThrow(
      "ratings",
    );
    expect(change({ lineup: lineup("DH", cf) })).toThrow("bats twice");
    expect(change({ startingPitcher: cf })).toThrow("two spots");
    expect(
      change({ lineup: away.lineup.map((e) => (e.spot === "DH" ? { ...e, spot: "LF" } : e)) }),
    ).toThrow("one spot");
  });

  it("can't share players with the other team", () => {
    expect(() => createGame({ ...setup, teams: [away, away] })).toThrow("both teams");
  });
});

describe("what is filed away", () => {
  it("is one record a half inning, the last one with the end of the game", () => {
    let running = startRunning(createGame(testSetup(1)));
    const halves = [];
    while (running.game.phase.at !== "final") {
      const step = advance(running.game, { until: "half" });
      running = keepUp(running, step);
      halves.push(...running.closed);
      const again = keepUp(running, step);
      expect([again.closed, again.current]).toEqual([[], running.current]);
    }
    const keys = halves.map((h) => `${h.inning}:${h.batting}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(types(halves[halves.length - 1]!.events).slice(-2)).toEqual(["halfEnd", "gameEnd"]);
    expect(running.current).toEqual([]);
  });

  it("logs who made each change, and a pinch hitter from the prompt once", () => {
    let hitters = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const { book } = playGame(testSetup(seed, { spread: 20 }));
      const { decisions } = book;
      hitters += decisions.filter((d) => d.kind === "pinchHitter").length;
      expect(decisions.some((d) => d.kind === "change" && d.as === "bat")).toBe(false);
      expect(decisions.every((d) => d.by === "computer")).toBe(true);
      expect(decisions.some((d) => d.kind === "strategy")).toBe(true);
    }
    expect(hitters).toBeGreaterThan(0);
  });
});
