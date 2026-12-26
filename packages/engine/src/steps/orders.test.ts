import { describe, expect, it } from "vitest";

import type { Answer, Game, Order, Question, RefusalReason } from "../contract";
import { testSetup } from "../testing";
import { advance, createGame } from "./index";

const setup = testSetup(31);
const manage: Order = { do: "takeSeat", seat: { side: 0, role: "manager" } };
const refusals = (events: ReturnType<typeof advance>["events"]): RefusalReason[] =>
  events.flatMap((e) => (e.type === "refused" ? [e.reason] : []));
const give = (game: Game, orders: Order[], answer?: Answer) =>
  advance(game, { orders, answer, until: "phase" });

/** Plays seeds until a manager's prompt of this kind is open. */
const untilAsked = (kind: Question["kind"], side: 0 | 1 = 0): Game => {
  for (let seed = 1; seed < 400; seed++) {
    let game = createGame(testSetup(seed));
    let orders: Order[] = [
      { do: "takeSeat", seat: { side, role: "manager" } },
      {
        do: "settings",
        side,
        // Nothing else is asked first, which would use up the batter's one question.
        value: {
          shift: kind === "shift",
          steal: kind === "steal",
          pinchHitter: kind === "pinchHitter",
          stealAt: 0.6,
        },
      },
    ];
    while (game.phase.at !== "final") {
      if (game.open?.kind === kind) return game;
      const answer = game.open ? ({ question: game.open.id, by: "skip" } as const) : undefined;
      game = advance(game, { orders, answer, until: "final" }).game;
      orders = [];
    }
  }
  throw new Error(`${kind} never came up`);
};
const say = (game: Game, value: unknown): Answer => ({
  question: game.open!.id,
  by: "person",
  value: value as never,
});

describe("substitutions", () => {
  it("put a batter in at once between pitches, and nobody comes back", () => {
    const { game } = advance(createGame(setup), { until: "pitch" });
    const out = game.now.teams[0].batting[4]!;
    const on = game.now.teams[0].bench[0]!;
    const swap: Order = { do: "substitute", side: 0, out, in: on };
    const next = give(game, [swap]);
    expect(next.game.now.teams[0].batting[4]).toBe(on);
    expect(next.game.now.teams[0].used).toEqual([out]);
    expect(refusals(give(next.game, [{ ...swap, out: on, in: out }]).events)).toEqual([]);
    const later = advance(next.game, { until: "half", orders: [{ ...swap, out: on, in: out }] });
    expect(refusals(later.events)).toEqual(["alreadyUsed"]);
  });

  it("wait for the ball to be dead", () => {
    let { game } = advance(createGame(setup), { until: "phase" });
    while (game.phase.at !== "live") game = advance(game, { until: "phase" }).game;
    const on = game.now.teams[1].bullpen[0]!;
    const asked = advance(game, {
      until: "tick",
      orders: [{ do: "changePitcher", side: 1, in: on }],
    });
    expect(asked.game.now.teams[1].fielders.P).not.toBe(on);
    let after = asked.game;
    while (after.waiting.length > 0) after = advance(after, { until: "phase" }).game;
    expect(after.now.teams[1].fielders.P).toBe(on);
    expect(after.now.teams[1].pitches).toBeLessThanOrEqual(1);
  });

  it("take only relievers to the mound", () => {
    const { game } = advance(createGame(setup), { until: "pitch" });
    const fielder = game.now.teams[1].fielders.CF;
    const { events } = give(game, [{ do: "changePitcher", side: 1, in: fielder }]);
    expect(refusals(events)).toEqual(["notInGame"]);
  });
});

describe("orders that make no sense", () => {
  it("are refused with a reason", () => {
    const { game } = advance(createGame(setup), { until: "pitch" });
    const id = game.now.teams[0].batting[0]!;
    const run: Order = { do: "run", side: 0, id, intent: { do: "advance" } };
    expect(refusals(give(game, [run]).events)).toEqual(["seatNotHeld"]);
    const seat = { side: 0, role: "player", id } as const;
    expect(refusals(give(game, [{ do: "takeSeat", seat }, run]).events)).toEqual(["ballIsDead"]);
    const noQuestion: Answer = { question: "q9", by: "skip" };
    expect(refusals(give(game, [], noQuestion).events)).toEqual(["noSuchQuestion"]);
    const { game: over } = advance(game, { until: "final" });
    expect(refusals(give(over, [manage]).events)).toEqual(["gameOver"]);
  });
});

describe("a manager's prompts", () => {
  it("stay open until answered, and a wrong answer keeps them open", () => {
    const game = untilAsked("steal");
    const still = advance(game, { until: "final" });
    expect(still.game.open).toEqual(game.open);
    expect(still.events).toEqual([]);
    const wrong = advance(game, { until: "final", answer: say(game, "maybe") });
    expect(refusals(wrong.events)).toEqual(["notAnOption"]);
    expect(wrong.game.open).toEqual(game.open);
  });

  it("send the runner only on a yes", () => {
    const game = untilAsked("steal");
    const yes = advance(game, { until: "pitch", answer: say(game, "go") });
    expect(yes.events.some((e) => e.type === "going")).toBe(true);
    const silent = advance(game, {
      until: "pitch",
      answer: { question: game.open!.id, by: "timeout" },
    });
    expect(silent.events.some((e) => e.type === "going")).toBe(false);
    expect(silent.events).toContainEqual(
      expect.objectContaining({ type: "decided", kind: "steal", by: "timeout", value: "hold" }),
    );
  });

  it("never swing after a take, whatever comes", () => {
    const game = untilAsked("count30");
    const { events } = advance(game, { until: "pitch", answer: say(game, "take") });
    const calls = events.flatMap((e) => (e.type === "call" ? [e.call] : []));
    expect(["ball", "calledStrike", "hitBatter"]).toContain(calls[0]);
  });

  it("walk a batter without a pitch, asked of the team in the field", () => {
    const game = untilAsked("intentionalWalk");
    expect(game.now.batting).toBe(1);
    const batter = game.now.teams[1].batting[game.now.teams[1].up]!;
    const { game: after, events } = advance(game, { until: "phase", answer: say(game, "walk") });
    const done = after.phase.at === "dead" ? advance(after, { until: "phase" }).game : after;
    expect(done.now.bases[0]?.id).toBe(batter);
    expect(events.some((e) => e.type === "pitch")).toBe(false);
  });

  it("send a pinch hitter from the bench, best first", () => {
    const game = untilAsked("pinchHitter");
    if (game.open?.kind !== "pinchHitter") throw new Error("wrong prompt");
    const [on] = game.open.context.bench;
    const { events } = advance(game, { until: "pitch", answer: say(game, { send: on }) });
    expect(events).toContainEqual(expect.objectContaining({ type: "changed", in: on, as: "bat" }));
    const styled = advance(game, { until: "phase", answer: say(game, { style: "power" }) });
    expect(styled.game.now.style).toBe("power");
  });

  it("lay down a bunt", () => {
    const game = untilAsked("bunt");
    const { game: after } = advance(game, { until: "phase", answer: say(game, "bunt") });
    expect(after.now.order).toBe("bunt");
  });

  it("shift once per half inning, when it is allowed", () => {
    const game = untilAsked("shift");
    const { game: after } = advance(game, { until: "phase", answer: say(game, "shift") });
    expect(after.now.teams[0].shift).toBe(true);
  });

  it("go away when the person leaves, and the computer takes over", () => {
    const game = untilAsked("steal");
    const { game: after } = advance(game, {
      until: "final",
      orders: [{ do: "leaveSeat", seat: { side: 0, role: "manager" } }],
    });
    expect(after.phase.at).toBe("final");
  });

  it("start again when the batter is replaced while one is open", () => {
    const game = untilAsked("count02");
    const team = game.now.teams[0];
    const swap: Order = {
      do: "substitute",
      side: 0,
      out: team.batting[team.up]!,
      in: team.bench[0]!,
    };
    const { game: after } = advance(game, { until: "phase", orders: [swap] });
    expect(after.now.strikes).toBe(2);
    expect(after.now.teams[0].batting[team.up]).toBe(swap.in);
  });
});
