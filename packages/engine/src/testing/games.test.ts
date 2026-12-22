import { describe, expect, it } from "vitest";

import type { Game, Order, Question } from "../contract";
import { advance, createGame } from "../steps";
import { playGame, problemsIn, testSetup, testTeam } from "./index";

/** `ENGINE_GAMES=1000 yarn workspace @blipit/engine test` plays the full set. */
const GAMES = Number(process.env.ENGINE_GAMES ?? 30);

const freeze = <T>(value: T): T => {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
};

describe("whole games", () => {
  it("finish by the rules, with books that add up and no play cut short", () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= GAMES; seed++) {
      const { game, book, closed } = playGame(testSetup(seed, { spread: seed % 2 ? 20 : 0 }));
      wrong.push(...problemsIn(game, book).map((problem) => `${seed}: ${problem}`));
      const events = closed.flat();
      if (events.some((e) => e.type === "stopped")) wrong.push(`${seed}: a play never ended`);
    }
    expect(wrong).toEqual([]);
  });

  it("stay near real baseball", () => {
    let [runs, batters, strikeouts, walks, hits, atBats] = [0, 0, 0, 0, 0, 0];
    let [taken, calledStrikes] = [0, 0];
    for (let seed = 1; seed <= 20; seed++) {
      const { book, closed } = playGame(testSetup(seed));
      for (const e of closed.flat()) {
        if (e.type !== "call" || (e.call !== "ball" && e.call !== "calledStrike")) continue;
        taken++;
        if (e.call === "calledStrike") calledStrikes++;
      }
      for (const team of book.teams) {
        runs += team.runs;
        for (const b of Object.values(team.batters)) {
          batters += b.pa;
          strikeouts += b.so;
          walks += b.bb;
          hits += b.h;
          atBats += b.ab;
        }
      }
    }
    // Wide on purpose. Pieces 2 and 3 bring these into the requirements' ranges.
    const between = (value: number, low: number, high: number) => {
      expect(value).toBeGreaterThan(low);
      expect(value).toBeLessThan(high);
    };
    between(runs / 40, 3, 6);
    between(strikeouts / batters, 0.15, 0.28);
    between(walks / batters, 0.05, 0.12);
    between(hits / atBats, 0.21, 0.29);
    between(calledStrikes / taken, 0.28, 0.4);
  });

  it("refuse a team that can't play", () => {
    const setup = testSetup(1);
    const short = { ...testTeam("short"), lineup: testTeam("short").lineup.slice(1) };
    expect(() => createGame({ ...setup, teams: [short, setup.teams[1]] })).toThrow("nine");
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

  it("goes on exactly when saved, closed and reopened after every single step", () => {
    for (const seed of [11, 12]) {
      const one = testSetup(seed, { spread: 20 });
      const { game, book } = playGame(one, { until: "tick", reopen: true });
      const never = playGame(one);
      expect(game).toEqual(never.game);
      expect(book).toEqual(never.book);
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

  it("goes on exactly after a save halfway through a throw, in extra innings and with a prompt open", () => {
    const seat: Order = { do: "takeSeat", seat: { side: 1, role: "manager" } };
    const skip = (q: Question) => ({ question: q.id, by: "skip" }) as const;
    const moments = new Set<string>();
    for (let seed = 1; moments.size < 3 && seed < 80; seed++) {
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
        return { kind: "breaking", target: { x: 0.5, y: -0.5 } };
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

  it("bats, pitches, fields, runs and manages through full games", () => {
    const seen = new Set<string>();
    for (const seed of [21, 22]) {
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
});
