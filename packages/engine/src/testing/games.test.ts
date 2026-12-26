import { describe, expect, it } from "vitest";

import { takeTurn } from "../../takeTurn";
import type { Answer, Game, Order, Question } from "../contract";
import { draw } from "../random";
import { keepUp, startRunning } from "../save";
import { advance, createGame } from "../steps";
import { playGame, problemsIn, TEAM_KINDS, testSetup, testTeam } from "./index";

/** `ENGINE_GAMES=1000 yarn workspace @blipit/engine test` plays the full set. */
const GAMES = Number(process.env.ENGINE_GAMES ?? 30);

const freeze = <T>(value: T): T => {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
};

const between = (value: number, low: number, high: number) => {
  expect(value).toBeGreaterThan(low);
  expect(value).toBeLessThan(high);
};

describe("whole games", () => {
  it("finish by the rules, with books that add up and no play cut short", async () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= GAMES; seed++) {
      await takeTurn();
      const { game, book, closed } = playGame(testSetup(seed, { spread: seed % 2 ? 20 : 0 }));
      wrong.push(...problemsIn(game, book).map((problem) => `${seed}: ${problem}`));
      const events = closed.flatMap((half) => half.events);
      if (events.some((e) => e.type === "stopped")) wrong.push(`${seed}: a play never ended`);
    }
    expect(wrong).toEqual([]);
  });

  it("keep sacrifice bunts out of at-bats, and replaced hitters in the book", async () => {
    let [bunts, replaced] = [0, 0];
    // Bunts are rare, so play on until there is one.
    for (let seed = 1; seed <= 20 || (bunts === 0 && seed <= 80); seed++) {
      await takeTurn();
      const { book } = playGame(testSetup(seed));
      for (const { batters, order } of book.teams) {
        for (const b of Object.values(batters))
          expect(b.pa).toBe(b.ab + b.bb + b.hbp + b.sf + b.sh);
        bunts += Object.values(batters).filter((b) => b.sh > 0).length;
        for (const spot of order.filter((ids) => ids.length > 1)) {
          replaced++;
          expect(batters[spot[0]!]).toBeDefined();
        }
      }
    }
    expect(bunts).toBeGreaterThan(0);
    expect(replaced).toBeGreaterThan(0);
  });

  it.each(["average", "starter", "generated", "strong"] as const)(
    "have the strikeouts, walks and called strikes of real baseball, with %s teams",
    async (kind) => {
      const total = {
        pa: 0,
        so: 0,
        bb: 0,
        looking: 0,
        taken: 0,
        called: 0,
        wrong: 0,
        pitches: 0,
        hbp: 0,
        hr: 0,
        runs: 0,
      };
      const spread = kind === "average" ? 0 : TEAM_KINDS[kind];
      for (let seed = 1; seed <= GAMES; seed++) {
        await takeTurn();
        const { book, closed } = playGame(testSetup(seed, { spread }));
        for (const e of closed.flatMap((half) => half.events)) {
          if (e.type !== "call") continue;
          total.pitches++;
          if (e.call !== "ball" && e.call !== "calledStrike") continue;
          total.taken++;
          if (!e.correct) total.wrong++;
          if (e.call !== "calledStrike") continue;
          total.called++;
          if (e.count.strikes === 2) total.looking++;
        }
        total.runs += book.teams[0].runs + book.teams[1].runs;
        for (const b of book.teams.flatMap((team) => Object.values(team.batters))) {
          total.pa += b.pa;
          total.so += b.so;
          total.bb += b.bb;
          total.hbp += b.hbp;
          total.hr += b.hr;
        }
      }
      // The ranges in the requirements, and three standard errors of luck for this many games.
      const within = (part: number, whole: number, low: number, high: number) => {
        const luck = (rate: number) => 3 * Math.sqrt((rate * (1 - rate)) / whole);
        expect(part / whole).toBeGreaterThan(low - luck(low));
        expect(part / whole).toBeLessThan(high + luck(high));
      };
      within(total.so, total.pa, 0.21, 0.235);
      within(total.looking, total.so, 0.21, 0.27);
      within(total.bb, total.pa, 0.082, 0.095);
      within(total.called, total.taken, 0.3, 0.35);
      within(total.wrong, total.taken, 0.06, 0.08);
      expect(total.pitches / total.pa).toBeGreaterThan(3.8 - 0.4 / Math.sqrt(GAMES));
      expect(total.pitches / total.pa).toBeLessThan(4 + 0.4 / Math.sqrt(GAMES));
      within(total.hbp, total.pa, 0, 0.014);
      // Wide, because these four kinds of teams differ. The rates of average ones are in majors.test.ts.
      const luck = (spread: number) => 3 * Math.sqrt(spread / GAMES / 2);
      between(total.runs / GAMES / 2, 3.8 - luck(9.5), 5.3 + luck(9.5));
      between(total.hr / GAMES / 2, 0.7 - luck(0.7), 1.7 + luck(1.7));
    },
  );

  it.each(["aggressive", "patient", "contact", "power"] as const)(
    "aren't won by always telling a team to be %s",
    async (value) => {
      // The full set is 4,000 games for each strategy.
      const games = GAMES >= 1000 ? GAMES * 4 : GAMES;
      const off = { steal: false, bunt: false, intentionalWalk: false, pinchHitter: false };
      let won = 0;
      for (let seed = 1; seed <= games; seed++) {
        await takeTurn();
        const mine = (seed % 2) as 0 | 1;
        const first = ([0, 1] as const).flatMap((side): Order[] => [
          { do: "takeSeat", seat: { side, role: "manager" } },
          { do: "settings", side, value: off },
          { do: "strategy", side, value: side === mine ? value : "balanced" },
        ]);
        const answer = (q: Question) => ({ question: q.id, by: "skip" }) as const;
        const { score } = playGame(testSetup(seed), { first, answer }).game.now;
        if (score[mine] > score[mine === 0 ? 1 : 0]) won++;
      }
      // Only the full set can tell 54% from 56%; fewer games catch a runaway strategy.
      expect(won / games).toBeLessThan(0.54 + 1 / Math.sqrt(games));
    },
    1_800_000,
  );

  it("refuse a team that can't play", () => {
    const setup = testSetup(1);
    const short = { ...testTeam("short"), lineup: testTeam("short").lineup.slice(1) };
    expect(() => createGame({ ...setup, teams: [short, setup.teams[1]] })).toThrow("nine");
    const plate = { id: "u", name: "U", missRate: Number.NaN, zone: "average" } as const;
    const umpires = { plate, first: plate, second: plate, third: plate };
    expect(() => createGame({ ...setup, umpires })).toThrow("umpire");
  });
});

describe("the same game", () => {
  const setup = testSetup(11, { spread: 20 });
  const whole = playGame(setup);

  it.each(["tick", "phase", "pitch", "half"] as const)(
    "comes out stopping at every %s",
    (until) => {
      const { game, book } = playGame(setup, { until });
      expect(game).toEqual(whole.game);
      expect(book).toEqual(whole.book);
    },
  );

  it("goes on exactly when saved, closed and reopened after every single step", async () => {
    for (const seed of [11, 12]) {
      await takeTurn();
      const one = testSetup(seed, { spread: 20 });
      const { game, book } = playGame(one, { until: "tick", reopen: true });
      const never = playGame(one);
      expect(game).toEqual(never.game);
      expect(book).toEqual(never.book);
    }
  });

  it("goes on exactly when it is reopened after every pitch, over many games", async () => {
    // Seeds that came out differently before the chance of a steal counted every runner.
    for (const seed of [63, 67, 109, 124, 126, 150, 179, 180, 190, 243]) {
      await takeTurn();
      const one = testSetup(seed, { spread: 20 });
      const { game } = playGame(one, { until: "pitch", reopen: true });
      expect(game).toEqual(playGame(one).game);
    }
  });

  it("comes out with tracks on, and gets every actor's place in every play", () => {
    const { game, book } = playGame({ ...setup, tracks: true }, { until: "tick" });
    expect(game.now).toEqual(whole.game.now);
    expect(book).toEqual(whole.book);
    const { events } = advance(createGame({ ...setup, tracks: true }), { until: "final" });
    const tracks = events.flatMap((e) => (e.type === "playOver" && e.track ? [e.track] : []));
    expect(tracks.length).toBeGreaterThan(30);
    for (const { who, rows } of tracks) {
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) expect(row).toHaveLength(who.length * 2 + 3);
    }
  });

  it("goes on exactly after a save halfway through a throw, in extra innings and with a prompt open", async () => {
    const seat: Order = { do: "takeSeat", seat: { side: 1, role: "manager" } };
    const skip = (q: Question) => ({ question: q.id, by: "skip" }) as const;
    const moments = new Set<string>();
    for (let seed = 1; moments.size < 3 && seed < 80; seed++) {
      await takeTurn();
      const one = testSetup(seed);
      let game = advance(createGame(one), { orders: [seat], until: "phase" }).game;
      while (game.phase.at !== "final") {
        const thrown = game.phase.at === "live" && game.phase.play.ball.mode === "thrown";
        const moment = game.open ? "prompt" : game.now.inning > 9 ? "extra" : thrown ? "throw" : "";
        const answer = game.open ? skip(game.open) : undefined;
        const next = advance(game, { answer, until: "tick" });
        if (moment && !moments.has(moment)) {
          moments.add(moment);
          expect(advance(JSON.parse(JSON.stringify(game)), { answer, until: "tick" })).toEqual(
            next,
          );
        }
        game = next.game;
      }
    }
    expect([...moments].sort()).toEqual(["extra", "prompt", "throw"]);
  });

  it("is never changed in place", () => {
    let game = freeze(createGame(setup));
    for (let i = 0; i < 400; i++) game = freeze(advance(game, { until: "tick" }).game);
    expect(game.nextEvent).toBeGreaterThan(0);
  });

  it("doesn't come out with another seed", () => {
    const other = playGame({ ...setup, seed: 12 });
    expect(other.book.plays).not.toEqual(whole.book.plays);
  });
});

describe("a scripted person", () => {
  /** Answers everything without looking at the computer's choice. */
  const answers = (q: Question): unknown => {
    switch (q.kind) {
      case "pitch":
        return { kind: q.context.kinds[1], target: { x: 0.5, y: -0.5 } };
      case "swing": {
        const { seen, arrives, balls } = q.context;
        return Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1 && balls < 3
          ? { swing: true, at: arrives + 0.003, aim: seen }
          : { swing: false };
      }
      case "steal":
        return "go";
      case "bunt":
        return "bunt";
      case "count30":
        return "take";
      case "count02":
        return "protect";
      case "intentionalWalk":
        return "walk";
      case "pinchHitter":
        return q.context.bench[0] ? { send: q.context.bench[0] } : { style: "contact" };
      case "shift":
        return "shift";
    }
  };
  const setup = testSetup(21, { spread: 20 });
  const everyone = (setup: ReturnType<typeof testSetup>): Order[] =>
    ([0, 1] as const).flatMap((side): Order[] => [
      { do: "takeSeat", seat: { side, role: "manager" } },
      { do: "settings", side, value: { shift: true, stealAt: 0.5 } },
      ...Object.keys(setup.teams[side].players).map(
        (id): Order => ({ do: "takeSeat", seat: { side, role: "player", id } }),
      ),
    ]);

  it("bats, pitches, fields, runs and manages through full games", async () => {
    const seen = new Set<string>();
    for (const seed of [21, 22]) {
      await takeTurn();
      const one = testSetup(seed, { spread: 20 });
      const steer = (game: Game): Order[] => {
        if (game.phase.at !== "live") return [];
        const { play } = game.phase;
        const lead = play.runners.find((r) => r.done === null);
        const orders: Order[] = [];
        const [batting, fielding] = game.now.batting === 0 ? ([0, 1] as const) : ([1, 0] as const);
        // Sends the lead runner for the first second, then lets go of the stick.
        if (lead && play.tick === 1)
          orders.push({ do: "run", side: batting, id: lead.id, intent: { do: "advance" } });
        if (play.tick === 1)
          orders.push({
            do: "field",
            side: fielding,
            id: play.fielders[6]!.id,
            intent: { do: "go", to: [-60, -90] },
          });
        if (play.tick === 50)
          for (const id of Object.keys(play.control)) {
            const side = play.fielders.some((f) => f.id === id) ? fielding : batting;
            const seat = { side, role: "player", id } as const;
            orders.push({ do: "leaveSeat", seat }, { do: "takeSeat", seat });
          }
        return orders;
      };
      const { game, book } = playGame(one, {
        first: everyone(one),
        until: "tick",
        orders: steer,
        answer: (q) => {
          seen.add(q.kind);
          return { question: q.id, by: "person", value: answers(q) as never };
        },
      });
      expect(problemsIn(game, book)).toEqual([]);
      const log = book.decisions.filter((d) => d.kind !== "change");
      expect(log.length).toBeGreaterThan(0);
      expect(log.every((d) => "by" in d && d.by === "person")).toBe(true);
    }
    expect(seen).toContain("pitch");
    expect(seen).toContain("swing");
    expect(seen).toContain("steal");
  });

  it("who says nothing gets no steal, no bunt and no swing", () => {
    const { game, book } = playGame(setup, {
      first: everyone(setup),
      answer: (q) => ({ question: q.id, by: "timeout" }),
    });
    expect(problemsIn(game, book)).toEqual([]);
    expect(book.teams.every((team) => team.hits === 0)).toBe(true);
    expect(book.plays.every((p) => p.steal === null)).toBe(true);
  });

  it("who sends runners and fielders anywhere never makes a player vanish", async () => {
    let steered = 0;
    for (let seed = 1; seed <= 6; seed++) {
      await takeTurn();
      const one = testSetup(seed, { spread: 20 });
      let running = startRunning(createGame(one));
      let give = everyone(one);
      while (running.game.phase.at !== "final") {
        const { game } = running;
        const answer: Answer | undefined = game.open
          ? { question: game.open.id, by: "person", value: answers(game.open) as never }
          : undefined;
        if (game.phase.at === "live" && game.phase.play.tick % 20 === 1) {
          const { play } = game.phase;
          const at = (id: string, n: number) => Math.floor(draw(seed, [game.nextEvent, id]) * n);
          const [off, def] = game.now.batting === 0 ? ([0, 1] as const) : ([1, 0] as const);
          for (const { id } of play.runners.filter((r) => r.done === null)) {
            const go = (["hold", "advance", "retreat"] as const)[at(id, 3)]!;
            give.push({ do: "run", side: off, id, intent: { do: go } });
          }
          const { id } = play.fielders[at("who", 9)]!;
          const bag = (1 + at("bag", 4)) as 1 | 2 | 3 | 4;
          give.push({ do: "field", side: def, id, intent: { do: "throw", to: bag } });
          steered++;
        }
        const next = advance(game, { answer, orders: give, until: "tick" });
        give = [];
        for (const e of next.events) {
          expect(e.type).not.toBe("refused");
          if (e.type !== "playOver") continue;
          const people = (bases: Game["now"]["bases"]) => bases.filter(Boolean).length;
          const { ruling, after } = e;
          const before = people(game.now.bases) + (ruling.batter === null ? 0 : 1);
          const gone = ruling.outs.length + ruling.runs.length;
          if (after.outs < 3 && next.game.phase.at !== "final")
            expect(people(after.bases) + gone).toBe(before);
        }
        running = keepUp(running, next);
      }
      expect(problemsIn(running.game, running.book)).toEqual([]);
    }
    expect(steered).toBeGreaterThan(500);
  });
});
