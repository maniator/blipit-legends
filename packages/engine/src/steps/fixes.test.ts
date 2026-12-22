import { describe, expect, it } from "vitest";

import { takeTurn } from "../../takeTurn";
import type { Answer, Game, GameEvent, Order, OutMade, Setup } from "../contract";
import { battingRatings, playerOf } from "../people";
import { battedPath, landingOf, thrownPath } from "../physics";
import { diceFor } from "../random";
import { keepUp, openSaved, saveGame, startRunning, workloads } from "../save";
import { playGame, problemsIn, testSetup } from "../testing";
import { stealChance } from "./forecast";
import { advance, createGame } from "./index";
import { handsOf, startPlay, stepPlay } from "./play";
import { NO_STEAL } from "./seats";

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

  const runnerOnFirst = (speed: number) => {
    const setup = structuredClone(testSetup(1)) as Setup;
    const game = advance(createGame(setup), { until: "phase" }).game;
    const id = setup.teams[0].lineup[3]!.id;
    Object.assign(game.setup.teams[0].players[id]!.ratings, { speed });
    game.now.bases = [{ id, pitcher: "x", earned: true }, null, null];
    return { game, id };
  };
  const chanceAt = (speed: number) => {
    const { game, id } = runnerOnFirst(speed);
    return stealChance(game, id, 256);
  };

  it("leaves something to ask about on the slowest team, and little doubt with the fastest", () => {
    expect(chanceAt(-20)).toBeGreaterThan(0.62);
    expect(chanceAt(-10)).toBeGreaterThan(0.67);
    expect(chanceAt(0)).toBeGreaterThan(0.72);
    expect(chanceAt(0)).toBeLessThan(0.82);
    expect(chanceAt(20)).toBeGreaterThan(0.88);
    expect(chanceAt(20)).toBeLessThan(0.97);
  });

  it("is what comes out when the race is run with a game's own dice", () => {
    for (const speed of [-20, 0, 20]) {
      const { game, id } = runnerOnFirst(speed);
      const hands = handsOf(game);
      let safe = 0;
      for (let i = 0; i < 1500; i++) {
        const dice = diceFor(99, i);
        const play = startPlay(game, dice, {
          ...{ start: "steal", launch: null, going: id, batterRuns: false, bunt: false },
          ...{ flight: 17 / (39.5 + dice.normal("speed") * 2.8), away: null, outs: [] },
        });
        const runner = play.runners.find((r) => r.id === id)!;
        while (runner.done === null && runner.touched === 1)
          if (stepPlay(play, hands, dice, [])) break;
        if (runner.touched > 1) safe++;
      }
      expect(Math.abs(stealChance(game, id, 256) - safe / 1500)).toBeLessThan(0.035);
    }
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
    expect(next.events.filter((e) => e.type === "asked")).toHaveLength(1);
    // Told to go and then replaced: the order was for the first runner.
    const going = advance(game, { answer: yes(game, "go"), until: "phase" }).game;
    const told: Game = { ...going, phase: { at: "between" } };
    const after = advance(told, { orders: [swap], until: "pitch" });
    expect(after.events.some((e) => e.type === "going" && e.runner === runner)).toBe(false);
  });
});

describe("a steal that wasn't worth asking about", () => {
  const settle = (side: 0 | 1, stealAt: number): Order => ({
    do: "settings",
    side,
    value: { stealAt, pinchHitter: false, bunt: false },
  });
  /** Someone on first, and a manager who only wants to hear about a sure thing. */
  const quiet = (): Game => {
    const game = find(
      ({ phase, now }) =>
        phase.at === "set" && now.outs < 2 && now.bases[0] !== null && now.bases[1] === null,
      { orders: [...seats, settle(0, 1), settle(1, 1)] },
    );
    // Between two pitches of the same at-bat.
    return { ...game, phase: { at: "between" } };
  };

  it("is asked in the same at-bat once the manager wants to hear about it", () => {
    const game = quiet();
    expect(advance(game, { until: "phase" }).game.open).toBeNull();
    const orders = [settle(game.now.batting, 0)];
    expect(advance(game, { orders, until: "phase" }).game.open?.kind).toBe("steal");
  });

  it("is not asked again after an answer, whatever the settings", () => {
    const orders = [settle(0, 0), settle(1, 0)];
    const held = advance(quiet(), { orders, until: "phase" }).game;
    const { game } = advance(held, { answer: yes(held, "hold"), until: "phase" });
    const later: Game = { ...game, phase: { at: "between" } };
    const again = advance(later, { orders: [settle(game.now.batting, 0.1)], until: "phase" });
    expect(again.game.open).toBeNull();
  });

  it("is asked once a person takes over from a computer that found it not worth it", () => {
    const asks: Order[] = ([0, 1] as const).map((side) => ({
      do: "settings",
      side,
      value: { stealAt: 0, computerStealAt: 0, pinchHitter: false, bunt: false },
    }));
    const wanted = ({ phase, now }: Game) =>
      phase.at === "set" &&
      now.outs < 2 &&
      now.bases[0] !== null &&
      now.bases[1] === null &&
      !now.asked.includes("steal");
    // The computer doesn't run in a game that is decided.
    const game = find(wanted, { orders: asks, spread: 20 });
    const between: Game = { ...game, phase: { at: "between" } };
    expect(advance(between, { until: "phase" }).game.open).toBeNull();
    const { open } = advance(between, { orders: seats, until: "phase" }).game;
    expect(open?.kind).toBe("steal");
  });

  it("stays open for a pinch runner with too small a chance to be asked about", () => {
    const orders = [settle(0, 0), settle(1, 0)];
    const { game } = advance(quiet(), { orders, until: "phase" });
    const side = game.now.batting;
    const { runner } = game.open!.context as { runner: string };
    const on = game.now.teams[side].bench[0]!;
    const next = advance(game, {
      orders: [settle(side, 1), { do: "substitute", side, out: runner, in: on }],
      until: "now",
    });
    expect(next.game.open?.context).toMatchObject({ runner: on });
  });

  it("is looked at again when a wild pitch moves the runner up", () => {
    const wanted: Order[] = [...seats, settle(0, 1), settle(1, 1)];
    // The runner on first takes second while the batter's turn goes on.
    const game = find(
      ({ phase, now }) =>
        phase.at === "dead" &&
        phase.ruling.batter === null &&
        now.asked.includes(NO_STEAL) &&
        now.outs + phase.ruling.outs.length < 2 &&
        now.bases[0] !== null &&
        phase.ruling.bases[1]?.id === now.bases[0].id &&
        phase.ruling.bases[2] === null,
      { orders: wanted },
    );
    const ruled = advance(game, { until: "phase" }).game;
    expect(ruled.now.asked).not.toContain(NO_STEAL);
  });
});

describe("a hitter's turns at bat", () => {
  it("wear them out from the fourth on, later with stamina, and only so far", () => {
    const { setup } = createGame(testSetup(1));
    const [player] = Object.values(setup.teams[0].players);
    const lost = (turns: number, stamina = 0) => {
      const one = { ...player!, ratings: { ...player!.ratings, contact: 0, power: 0, stamina } };
      const { contact, power } = battingRatings(one, turns);
      return [contact, power];
    };
    expect(lost(3)).toEqual([0, 0]);
    expect(lost(4)).toEqual([-1, -1]);
    expect(lost(6)).toEqual([-4, -2]);
    expect(lost(4, 10)).toEqual([0, 0]);
    expect(lost(3, -10)).toEqual([-3, -1]);
    expect(lost(40)).toEqual([-10, -6]);
  });

  it("wear them out when the prompt says so, for every stamina in the team editor", () => {
    const { setup } = createGame(testSetup(1));
    const [player] = Object.values(setup.teams[0].players);
    const firstTired = (editor: number) => {
      const ratings = { ...player!.ratings, contact: 0, stamina: (editor - 60) / 3 };
      return [1, 2, 3, 4, 5, 6].find((n) => battingRatings({ ...player!, ratings }, n).contact < 0);
    };
    // Today's game rounds these to -20, -20, -10, -5, 0, 5, 10, 20 and 20 points from average.
    expect([0, 44, 50, 57, 60, 63, 70, 76, 100].map(firstTired)).toEqual([
      2, 2, 3, 3, 4, 5, 5, 6, 6,
    ]);
  });

  it("count when the computer weighs a pinch hitter", () => {
    const sends = (game: Game) =>
      advance(game, { until: "phase" }).events.some((e) => e.type === "changed" && e.as === "bat");
    const worn = (game: Game): Game => {
      const { batting, teams } = game.now;
      const { batting: order, up, turns } = teams[batting];
      const later = { ...teams[batting], turns: { ...turns, [order[up]!]: 12 } };
      const both = batting === 0 ? ([later, teams[1]] as const) : ([teams[0], later] as const);
      return { ...game, now: { ...game.now, teams: [...both] } };
    };
    // Somebody the computer leaves in, and would take out for being worn out and nothing else.
    const game = find((g) => !sends(g) && sends(worn(g)));
    expect(game.now.inning).toBeGreaterThanOrEqual(7);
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

  it("adds up with pitchers who bat, and even with nobody left in the bullpen", async () => {
    for (let seed = 1; seed <= 12; seed++) {
      await takeTurn();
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
    // The same with nobody left to relieve, when somebody from the bench has to pitch.
    const alone = structuredClone(game);
    const team = alone.now.teams[side];
    team.bullpen = [];
    const order: Order = { do: "substitute", side, out: team.fielders.P, in: team.bench[0]! };
    const { now } = advance(alone, { orders: [order], until: "phase" }).game;
    expect(now.bases[1]?.pitcher).toBe(team.bench[0]);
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

  it("logs who made each change, and a pinch hitter from the prompt once", async () => {
    let hitters = 0;
    for (let seed = 1; seed <= 15; seed++) {
      await takeTurn();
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

describe("a steal or a bunt that hasn't happened yet", () => {
  const styled = (want: "steal" | "bunt", answer: unknown) => {
    // Play on from the question until the batter fouls one off.
    for (let seed = 1; seed < 400; seed++) {
      let game = createGame(testSetup(seed, { spread: 20 }));
      let give: Order[] = [
        ...seats,
        ...([0, 1] as const).map(
          (side): Order => ({
            do: "settings",
            side,
            value: {
              stealAt: 0.5,
              pinchHitter: false,
              steal: want === "steal",
              bunt: want === "bunt",
            },
          }),
        ),
      ];
      let said = false;
      while (game.phase.at !== "final") {
        const reply: Answer | undefined = game.open
          ? game.open.kind === want
            ? yes(game, answer)
            : { question: game.open.id, by: "skip" }
          : undefined;
        if (game.open?.kind === want) said = true;
        const next = advance(game, { orders: give, answer: reply, until: "phase" });
        give = [];
        for (const e of next.events) {
          if (e.type !== "playOver" || !said) continue;
          const fouled =
            game.phase.at === "dead" &&
            game.phase.pitch?.call === "foul" &&
            e.ruling.batter === null &&
            next.game.now.strikes < 2;
          if (fouled) return next.game;
          said = false;
        }
        game = next.game;
      }
    }
    throw new Error("Never came up");
  };

  it("stays on after a foul", () => {
    expect(styled("bunt", "bunt").now.order).toBe("bunt");
    const running = styled("steal", "go");
    expect(running.now.bases.some((r) => r?.id === running.now.going)).toBe(true);
    expect(running.now.going).not.toBeNull();
  });

  it("is asked again when the other side brings in a new pitcher", () => {
    const game = styled("steal", "go");
    const side = game.now.batting === 0 ? 1 : 0;
    const on = game.now.teams[side].bullpen[0]!;
    const next = advance(game, {
      orders: [{ do: "changePitcher", side, in: on }],
      until: "phase",
    });
    expect(next.game.now.going).toBeNull();
  });
});

describe("a runner who is going when the ball is caught", () => {
  it("goes back and stays there", () => {
    let back = 0;
    for (let seed = 1; seed <= 200 && back < 8; seed++) {
      let game = createGame(testSetup(seed, { spread: 15 }));
      let [home, tagged] = [false, false];
      while (game.phase.at !== "final") {
        if (game.phase.at === "live" && game.phase.play.caught && game.phase.play.going) {
          const { play } = game.phase;
          const runner = play.runners.find((r) => r.id === play.going)!;
          if (home) {
            back++;
            // Only a runner who tags up may go now, never one who is still stealing.
            const intent = play.intents[runner.id];
            if (intent?.do === "advance" && !tagged) expect(intent.why?.reason).toBe("tagUp");
            tagged = intent?.do === "advance";
          }
          home = !runner.mustReturn;
        } else home = tagged = false;
        game = advance(game, { until: game.phase.at === "live" ? "tick" : "phase" }).game;
      }
    }
    expect(back).toBeGreaterThan(0);
  });
});

describe("a pitch that gets away", () => {
  it("is in the play list exactly when someone moves up on it", async () => {
    let away = 0;
    for (let seed = 1; seed <= 40; seed++) {
      await takeTurn();
      const { events } = advance(createGame(testSetup(seed, { spread: 15 })), { until: "final" });
      const { book } = playGame(testSetup(seed, { spread: 15 }));
      const plays = events.flatMap((e) => (e.type === "playOver" && e.away ? [e] : []));
      away += plays.length;
      const listed = book.plays.filter((p) => p.away).map((p) => p.n);
      expect(listed).toEqual(plays.map((p) => p.n));
      for (const p of plays)
        expect(p.ruling.runs.length > 0 || p.after.bases.some(Boolean)).toBe(true);
    }
    expect(away).toBeGreaterThan(0);
  });
});

describe("orders from outside", () => {
  it("that make no sense are refused, never thrown on", () => {
    const { game } = advance(createGame(testSetup(1)), { until: "phase" });
    const id = game.now.teams[1].fielders.CF;
    const bad = [
      null,
      "bunt",
      { do: "fly", side: 0 },
      { do: "settings", side: 0, value: null },
      { do: "takeSeat" },
      { do: "takeSeat", seat: { side: 0, role: "player", id: "nobody" } },
      { do: "takeSeat", seat: { side: 0, role: "player", id: "toString" } },
      { do: "strategy", side: 5, value: "power" },
      { do: "substitute", side: 2, out: id, in: id },
      { do: "changePitcher", side: 0, in: "nobody" },
      { do: "field", side: 1, id, intent: { do: "go" } },
      { do: "field", side: 1, id, intent: { do: "throw", to: id } },
      { do: "run", side: 0, id },
    ] as unknown as Order[];
    for (const order of bad) {
      const { events, game: next } = advance(game, { orders: [order], until: "tick" });
      expect(events[0]).toMatchObject({ type: "refused", reason: "notAnOption" });
      expect(next.held).toEqual([]);
    }
  });

  it("can't set the style of a team the computer runs", () => {
    const { game } = advance(createGame(testSetup(1)), { until: "phase" });
    const between: Game = { ...game, phase: { at: "between" } };
    const order: Order = { do: "strategy", side: 0, value: "power" };
    const { events } = advance(between, { orders: [order], until: "phase" });
    expect(events).toContainEqual({ ...events[0], type: "refused", reason: "seatNotHeld", order });
  });

  it("for a shift stand when nobody answers the shift prompt", () => {
    const on = ([0, 1] as const).map(
      (side): Order => ({ do: "settings", side, value: { shift: true } }),
    );
    const game = find((g) => g.open?.kind === "shift", { orders: [...seats, ...on] });
    const { side } = game.open!.seat;
    const { game: next } = advance(game, {
      orders: [{ do: "shift", side, on: true }],
      answer: { question: game.open!.id, by: "timeout" },
      until: "phase",
    });
    expect(next.now.teams[side].shift).toBe(true);
  });
});

describe("pitchers who bat", () => {
  it("go on as the designated hitter when they are relieved", async () => {
    for (let seed = 1; seed <= 6; seed++) {
      await takeTurn();
      const setup = testSetup(seed);
      const teams = setup.teams.map((team) => ({
        ...team,
        lineup: team.lineup.map((e) => (e.spot === "DH" ? { ...e, id: team.startingPitcher } : e)),
      }));
      const { game, book } = playGame({ ...setup, teams: [teams[0]!, teams[1]!] });
      expect(problemsIn(game, book)).toEqual([]);
      for (const side of [0, 1] as const)
        for (const id of setup.teams[side].bullpen)
          expect(book.teams[side].batters[id]).toBeUndefined();
    }
  });

  it("aren't replaced in the box when a pinch hitter is up for them", () => {
    const game = find(
      (g) => {
        const { batting, up, fielders, bench } = g.now.teams[g.now.batting];
        return g.phase.at === "between" && !g.open && batting[up] === fielders.P && !!bench[0];
      },
      { setup: noDh, orders: seats },
    );
    const side = game.now.batting;
    const team = game.now.teams[side];
    const [hitter, arm] = [team.bench[0]!, team.bullpen[0]!];
    const orders: Order[] = [
      { do: "substitute", side, out: team.fielders.P, in: hitter },
      { do: "changePitcher", side, in: arm },
    ];
    let { game: next } = advance(game, { orders, until: "phase" });
    expect(next.now.teams[side].batting[team.up]).toBe(hitter);
    while (next.now.batting === side) {
      const answer: Answer | undefined = next.open
        ? { question: next.open.id, by: "skip" }
        : undefined;
      next = advance(next, { answer, until: "phase" }).game;
    }
    while (next.phase.at === "between" && !next.open) next = advance(next, { until: "phase" }).game;
    expect(next.now.teams[side].fielders.P).toBe(arm);
  });
});

describe("a throw to where the thrower stands", () => {
  it("still has a direction, so the play can end", () => {
    const path = thrownPath([3, -4], [3, -4], 30, 0, 0);
    expect(path.points.flat().every(Number.isFinite)).toBe(true);
  });
});

describe("a broken save", () => {
  it("is refused, whichever part of a team or phase is missing", () => {
    const { game } = advance(createGame(testSetup(1)), { until: "phase" });
    const good = saveGame(startRunning(createGame(testSetup(1))));
    const { now } = good.snapshot!;
    for (const part of ["bench", "bullpen", "used", "settings", "turns", "pitches"] as const) {
      const teams = [{ ...now.teams[0], [part]: undefined }, now.teams[1]];
      expect(
        openSaved({ ...good, snapshot: { ...good.snapshot, now: { ...now, teams } } }).ok,
      ).toBe(false);
    }
    expect(game.phase.at).toBe("set");
    for (const at of ["delivery", "flight", "plate", "live", "dead", "final", "odd"])
      expect(openSaved({ ...good, snapshot: { ...good.snapshot, phase: { at } } }).ok).toBe(false);
  });
});

describe("a save in the middle of a play", () => {
  it("is refused when anything the play needs is missing", () => {
    let running = startRunning(createGame(testSetup(1)));
    const live = () => {
      const { phase } = running.game;
      return phase.at === "live" && phase.play.ball.mode === "batted" && phase.play.runners.length;
    };
    while (!live()) running = keepUp(running, advance(running.game, { until: "tick" }));
    const text = JSON.stringify(saveGame(running));
    expect(openSaved(JSON.parse(text)).ok).toBe(true);
    const without = (list: "fielders" | "runners" | "ball", key: string) => {
      type Part = Record<string, unknown>;
      const saved = JSON.parse(text) as {
        snapshot: { phase: { play: { fielders: Part[]; runners: Part[]; ball: Part } } };
      };
      const { [list]: part } = saved.snapshot.phase.play;
      delete (Array.isArray(part) ? part[0]! : part)[key];
      return openSaved(saved).ok;
    };
    for (const key of ["x", "vx", "speed", "arm", "ran", "busyUntil"])
      expect([key, without("fielders", key)]).toEqual([key, false]);
    for (const key of ["along", "pace", "speed", "from", "touched", "starts"])
      expect([key, without("runners", key)]).toEqual([key, false]);
    expect(without("ball", "path")).toBe(false);
  });
});

describe("a foul pop in a game", () => {
  /** A game with a ball in the air over foul ground, on a 1-1 count. */
  const popped = (catches: boolean, strikes = 1, bunt = false): Game => {
    const base = find(
      (g) =>
        g.phase.at === "live" && g.phase.play.start === "contact" && !g.now.bases.some(Boolean),
    );
    if (base.phase.at !== "live") throw new Error("Not live");
    const launch = { speed: 28, angle: 60, spray: 60 };
    const path = battedPath(launch, 0);
    const [x, z] = landingOf(path);
    const { play } = base.phase;
    const fielders = play.fielders.map((f) =>
      f.spot === "1B" && catches ? { ...f, x, z, busyUntil: 0 } : { ...f, busyUntil: 9999 },
    );
    return {
      ...base,
      now: { ...base.now, balls: 1, strikes },
      phase: {
        ...base.phase,
        count: { balls: 1, strikes: 2 },
        play: {
          ...play,
          ...{ bunt, launch, foul: true, infieldFly: false, outs: [], fielders },
          landing: [x, z],
          ball: { mode: "batted", path },
        },
      },
    };
  };

  it("is called only once it is caught or down", () => {
    for (const [catches, call] of [
      [true, "inPlay"],
      [false, "foul"],
    ] as const) {
      const { game, events } = advance(popped(catches), { until: "pitch" });
      expect(events.filter((e) => e.type === "call")).toMatchObject([{ call }]);
      const over = events.find((e) => e.type === "playOver");
      expect(over).toMatchObject({
        launch: { spray: 60 },
        landing: [expect.any(Number), expect.any(Number)],
        ruling: { batter: catches ? "out" : null },
      });
      if (!catches) expect([game.now.balls, game.now.strikes]).toEqual([1, 2]);
    }
  });

  it("is strike three on a bunt with two strikes", () => {
    const { events } = advance(popped(false, 2, true), { until: "pitch" });
    expect(events.find((e) => e.type === "playOver")).toMatchObject({
      ruling: { batter: "strikeout" },
    });
    expect(types(events).filter((t) => t === "out")).toHaveLength(1);
  });

  it("never has a fair path, not even along the ground or off the wall", () => {
    for (const angle of [-20, 0, 2, 5, 20, 40, 70])
      for (const speed of [15, 30, 45, 52])
        for (const spray of [-80, -46, 46, 80])
          expect(battedPath({ speed, angle, spray }, 0).leaves?.how).toBe("foul");
  });
});

describe("a runner who takes an extra base", () => {
  it("says so, with what they would have done otherwise", () => {
    const chose = [1, 2, 3, 4, 5].flatMap((seed) =>
      advance(createGame(testSetup(seed, { spread: 15 })), { until: "final" }).events.filter(
        (e) => e.type === "chose" && e.what === "advance",
      ),
    );
    expect(chose.length).toBeGreaterThan(0);
    for (const e of chose) {
      if (e.type !== "chose") continue;
      expect(e.why.instead).toBe("hold");
      expect(e.why.chance).toBeGreaterThan(0);
      expect(e.why.chance).toBeLessThan(1);
    }
  });
});

describe("a sign given to one team", () => {
  it("is gone when the other team comes up", () => {
    const base = find((g) => g.phase.at === "dead" && g.now.outs === 2 && g.now.inning === 1);
    if (base.phase.at !== "dead") throw new Error("Not dead");
    const outs: OutMade[] = [{ id: "x", how: "tag", credit: [], at: null, tick: 1 }];
    const ruling = { ...base.phase.ruling, batter: null, outs, runs: [] };
    const signed: Game = {
      ...base,
      now: { ...base.now, order: "bunt" },
      phase: { ...base.phase, ruling },
    };
    const { game } = advance(signed, { until: "phase" });
    expect(game.now.batting).not.toBe(base.now.batting);
    expect([game.now.order, game.now.going]).toEqual([null, null]);
  });
});

describe("stopping at now", () => {
  it("makes several substitutions between two pitches, with no pitch in between", () => {
    const game = find(
      (g) => g.phase.at === "between" && g.now.pitchNo > 5 && g.now.bases[0] !== null,
    );
    const side = game.now.batting;
    const { batting: order, up, bench } = game.now.teams[side];
    const swap = (out: string, on: string): Order => ({ do: "substitute", side, out, in: on });
    const orders = [
      swap(order[up]!, bench[0]!),
      swap(game.now.bases[0]!.id, bench[1]!),
      swap(order[(up + 1) % 9]!, bench[2]!),
    ];
    let next = game;
    for (const one of orders) {
      const step = advance(next, { orders: [one], until: "now" });
      expect(types(step.events)).toEqual(["changed", "ordered"]);
      next = step.game;
    }
    expect(next.now.teams[side].batting).toEqual(expect.arrayContaining(bench.slice(0, 3)));
    expect(next.phase).toEqual({ at: "between" });
    expect(next.now.pitchNo).toBe(game.now.pitchNo);
    // One at a time or all together, the game is the same.
    const together = advance(game, { orders, until: "final" });
    expect(advance(next, { until: "final" }).game).toEqual(together.game);
  });

  it("anywhere in a game changes nothing", () => {
    const setup = testSetup(14, { spread: 20 });
    let game = createGame(setup);
    while (game.phase.at !== "final") {
      const still = advance(game, { until: "now" });
      expect(still).toEqual({ game, events: [] });
      game = advance(still.game, { until: "phase" }).game;
    }
    expect(game).toEqual(playGame(setup).game);
  });

  it.each([
    ["pitch", "set", { kind: "curveball", target: { x: 0.4, y: -0.9 } }],
    ["swing", "flight", { swing: true, at: 0.42, aim: { x: 0, y: 0 } }],
  ])("keeps the %s a person chose, in a save too", (kind, phase, value) => {
    const { teams } = testSetup(1);
    const people = teams.flatMap(({ players }, side) =>
      Object.keys(players).map(
        (id): Order => ({ do: "takeSeat", seat: { side: side as 0 | 1, role: "player", id } }),
      ),
    );
    let running = startRunning(createGame(testSetup(1)));
    let give = people;
    while (running.game.open?.kind !== kind) {
      const { open } = running.game;
      const answer: Answer | undefined = open ? { question: open.id, by: "skip" } : undefined;
      running = keepUp(running, advance(running.game, { answer, orders: give, until: "phase" }));
      give = [];
    }
    const answer = yes(running.game, value);
    const direct = keepUp(running, advance(running.game, { answer, until: "phase" }));
    const kept = keepUp(running, advance(running.game, { answer, until: "now" }));
    expect(kept.game).toMatchObject({ phase: { at: phase }, open: null, chosen: value });
    const opened = openSaved(JSON.parse(JSON.stringify(saveGame(kept))));
    if (!opened.ok) throw new Error(opened.why);
    const later = keepUp(opened.running, advance(opened.running.game, { until: "phase" }));
    expect(later.game).toEqual(direct.game);
    expect(later.book).toEqual(direct.book);
    expect(later.game.chosen).toBeNull();
  });

  it("leaves an order that needs a dead ball waiting while it is live", () => {
    const game = find((g) => g.phase.at === "live");
    const side = game.now.batting === 0 ? 1 : 0;
    const order: Order = { do: "changePitcher", side, in: game.now.teams[side].bullpen[0]! };
    const next = advance(game, { orders: [order], until: "now" });
    expect(next.events).toEqual([]);
    expect(next.game.waiting).toEqual([order]);
  });
});

describe("a pinch hitter sent up with a style", () => {
  const onlyBats: Order[] = [
    ...seats,
    ...([0, 1] as const).map(
      (side): Order => ({ do: "settings", side, value: { steal: false, intentionalWalk: false } }),
    ),
  ];
  const question = () => find((g) => g.open?.kind === "pinchHitter", { orders: onlyBats });

  it("bats that way, in a save too, and the next batter doesn't", () => {
    const game = question();
    const side = game.now.batting;
    const send = game.now.teams[side].bench[0]!;
    const value = { send, style: "power" };
    const fresh = startRunning(game);
    // The game was found halfway, so its book starts there too.
    const running = { ...fresh, book: { ...fresh.book, next: game.nextEvent } };
    const sent = keepUp(running, advance(game, { answer: yes(game, value), until: "now" }));
    expect(sent.current).toContainEqual(expect.objectContaining({ type: "decided", value }));
    const opened = openSaved(JSON.parse(JSON.stringify(saveGame(sent))));
    if (!opened.ok) throw new Error(opened.why);
    let { game: next } = opened.running;
    const { up, batting: order } = next.now.teams[side];
    expect(order[up]).toBe(send);
    while (next.now.teams[side].up === up) {
      expect(next.now.style).toBe("power");
      const answer: Answer | undefined = next.open
        ? { question: next.open.id, by: "skip" }
        : undefined;
      next = advance(next, { answer, until: "pitch" }).game;
    }
    expect(next.now.style).toBeNull();
  });

  it("is refused when nobody bats that way", () => {
    const game = question();
    const send = game.now.teams[game.now.batting].bench[0]!;
    const next = advance(game, { answer: yes(game, { send, style: "wild" }), until: "now" });
    expect(next.events).toMatchObject([{ type: "refused", reason: "notAnOption" }]);
    expect(next.game.open).toEqual(game.open);
  });
});
