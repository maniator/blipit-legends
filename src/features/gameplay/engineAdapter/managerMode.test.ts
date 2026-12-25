import { advance, type Situation } from "@blipit/engine";
import type { State } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import { applyChoices, type ManagerChoices } from "@feat/gameplay/context/newEngine";
import { reinitSeed } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import {
  makeNewEngineTeams,
  type NewEngineGame,
  startNewEngineGame,
  WATCHING,
} from "@test/helpers/newEngine";
import { answersTo } from "@test/helpers/restlessManager";

/*
 * The Manager Mode checklist in _bmad-output/planning-artifacts/new-engine/prd.md, on the new
 * engine. "Same" works as in today's game; "fixed on purpose" is a difference listed there.
 * Items about the panel, the countdown, sounds and notifications are in
 * managerModeScreens.test.tsx.
 */

const runner = (id: string, pitcher = "H-arm1") => ({ id, pitcher, earned: true });
const settings = (change: Partial<ManagerDecisionValues>): ManagerDecisionValues => ({
  ...DEFAULT_MANAGER_DECISION_VALUES,
  ...change,
});

/** Manages the visitors, who bat first. Everything but the named prompts is off. */
const VISITORS = { managerMode: true, managedTeam: 0 as const };
const HOSTS = { managerMode: true, managedTeam: 1 as const };
const NOTHING = settings({
  stealEnabled: false,
  buntEnabled: false,
  ibbEnabled: false,
  pinchHitterEnabled: false,
});

/** Away batting, one pitch thrown long ago, so that only what a test sets up matters. */
const midGame = (change: (now: Situation) => void = () => {}, fast = false): NewEngineGame => {
  const teams = makeNewEngineTeams();
  if (fast) for (const id of ["A1", "A2"]) teams.playerOverrides[0][id].stats = { speed: 100 };
  const game = startNewEngineGame(5, { playerOverrides: teams.playerOverrides });
  game.pitch();
  game.arrange((now) => {
    Object.assign(now, { inning: 1, batting: 0, outs: 0, balls: 0, strikes: 0, asked: ["met"] });
    now.bases = [null, null, null];
    now.teams[0].up = 4;
    change(now);
  });
  return game;
};

/** Throws pitches while `on` holds, saying no to every prompt but telling `asked` about it. */
const playWhile = (
  game: NewEngineGame,
  choices: Partial<ManagerChoices>,
  on: (view: State) => boolean,
  asked: (kind: string) => void = () => {},
): void => {
  for (let i = 0; i < 2000 && !game.view().gameOver && on(game.view()); i++) {
    const { pendingDecision } = game.pitch(choices);
    if (!pendingDecision) continue;
    asked(pendingDecision.kind);
    game.send({ type: "skip_decision" });
  }
};

const kind = (view: State) => view.pendingDecision?.kind ?? null;
const lateAndClose = (now: Situation) => {
  now.inning = 8;
  now.score = [2, 3];
};
const stealSpot = (now: Situation) => {
  now.bases[0] = runner("A1");
};
/**
 * A whole game against the computer, by somebody who manages the visitors and always gives the same
 * answer. `others` seeds the generator that the rest of the app draws from meanwhile.
 */
const playAgainstComputer = (seed: number, answer: "yes" | "pass", others = seed) => {
  reinitSeed(String(seed));
  const game = startNewEngineGame(seed);
  reinitSeed(String(others));
  for (let i = 0; i < 2000 && !game.view().gameOver; i++) {
    const { pendingDecision } = game.pitch(VISITORS);
    if (!pendingDecision) continue;
    game.send(answer === "yes" ? answersTo(pendingDecision)[0] : { type: "skip_decision" });
  }
  const { gameOver, decisionLog, score, pitcherGameLog } = game.view();
  expect(gameOver).toBe(true);
  return {
    computer: decisionLog.filter((entry) => entry.endsWith(":computer")),
    whole: { decisionLog, score, pitcherGameLog, log: game.log, events: game.events() },
  };
};

/** With an out on the board and a strike on the batter, the computer is readier to send a runner. */
const computerStealSpot = (now: Situation) => {
  stealSpot(now);
  Object.assign(now, { outs: 1, strikes: 1 });
};
const pinchSpot = (now: Situation) => {
  lateAndClose(now);
  now.outs = 1;
  now.bases[1] = runner("A3");
};

describe("prompts", () => {
  it("1, same: a steal is offered with the next base open and fewer than two outs", () => {
    expect(kind(midGame(stealSpot, true).pitch(VISITORS))).toBe("steal");
    const twoOut = midGame((now) => {
      stealSpot(now);
      now.outs = 2;
    }, true);
    expect(kind(twoOut.pitch(VISITORS))).toBeNull();
    const taken = midGame((now) => {
      stealSpot(now);
      now.bases[1] = runner("A2");
      now.bases[2] = runner("A3");
    }, true);
    expect(kind(taken.pitch(VISITORS))).not.toBe("steal");
  });

  it("1, same: an offer that wasn't worth making is made once the threshold is lowered", () => {
    const game = midGame(stealSpot, true);
    expect(
      kind(game.pitch({ ...VISITORS, decisionValues: settings({ stealMinOfferPct: 99 }) })),
    ).toBe(null);
    // The same at-bat, one pitch later.
    game.arrange((now) => {
      stealSpot(now);
      Object.assign(now, { outs: 0, balls: 1, strikes: 0, asked: ["met", "noSteal"] });
    });
    expect(kind(game.pitch(VISITORS))).toBe("steal");
  });

  it("2, fixed on purpose: the steal chance is the engine's own forecast, as a whole percent", () => {
    const game = midGame(stealSpot, true);
    const shown = game.pitch(VISITORS).pendingDecision;
    const { open } = game.session().running.game;
    expect(open?.kind).toBe("steal");
    const chance = open?.kind === "steal" ? open.context.chance : 0;
    expect(shown).toEqual({ kind: "steal", base: 0, successPct: Math.round(chance * 100) });
  });

  it.each([
    { outs: 0, base: 0, offered: true },
    { outs: 0, base: 1, offered: true },
    { outs: 1, base: 1, offered: true },
    { outs: 1, base: 0, offered: false },
  ])("3, same: bunt with $outs out and a runner on base $base: $offered", (at) => {
    const game = midGame((now) => {
      now.inning = 6;
      now.outs = at.outs;
      now.bases[at.base] = runner("A3");
    });
    const decisionValues = settings({ stealEnabled: false });
    expect(kind(game.pitch({ ...VISITORS, decisionValues }))).toBe(at.offered ? "bunt" : null);
  });

  it.each([
    { name: "in the 5th", now: { inning: 5 }, offered: false },
    { name: "ahead", now: { score: [3, 2] }, offered: false },
    { name: "tied", now: { score: [2, 2] }, offered: true },
    { name: "two behind", now: { score: [0, 2] }, offered: true },
    { name: "three behind", now: { score: [0, 3] }, offered: false },
    { name: "at 1-1", now: { balls: 1, strikes: 1 }, offered: true },
    { name: "at 2-0", now: { balls: 2 }, offered: false },
    { name: "at 1-2", now: { balls: 1, strikes: 2 }, offered: false },
  ])("3, same: the limits of the bunt prompt: $name, $offered", ({ now: change, offered }) => {
    const game = midGame((now) => {
      now.bases[0] = runner("A3");
      Object.assign(now, { inning: 6 }, change);
    });
    const decisionValues = settings({ stealEnabled: false });
    expect(kind(game.pitch({ ...VISITORS, decisionValues }))).toBe(offered ? "bunt" : null);
  });

  it("3, same: a bunt is played at once", () => {
    const game = midGame((now) => {
      now.inning = 6;
      now.bases[0] = runner("A3");
    });
    const decisionValues = settings({ stealEnabled: false });
    const { pitchKey } = game.pitch({ ...VISITORS, decisionValues });
    const after = game.send({ type: "bunt_attempt", payload: { strategy: "balanced" } });
    expect(after.pitchKey).toBe(pitchKey + 1);
    expect(game.log).toContain("Batter squares to bunt...");
    expect(after.atBatPitches?.at(-1)?.bunt).toBe(true);
    expect(after.decisionLog).toContain(`${pitchKey}:bunt`);
  });

  it("3: a bunter who pulls the bat back took the pitch", () => {
    const decisionValues = settings({ stealEnabled: false });
    let pulledBack = 0;
    for (let pitchNo = 100; pitchNo < 4000 && pulledBack < 3; pitchNo += 100) {
      const game = midGame((now) => {
        Object.assign(now, { inning: 6, pitchNo });
        now.bases[0] = runner("A3");
      });
      const { pitchKey } = game.pitch({ ...VISITORS, decisionValues });
      const after = game.send({ type: "bunt_attempt", payload: { strategy: "balanced" } });
      const record = after.atBatPitches?.find((one) => one.pitchKey === pitchKey);
      if (record?.outcome !== "ball") continue;
      pulledBack++;
      expect(record.bunt).toBe(false);
      expect(record.pitchType).not.toBeNull();
      expect(game.log).toContain("Batter squares to bunt...");
    }
    expect(pulledBack).toBe(3);
  });

  it("4, fixed on purpose: a batter told to take on 3-0 never swings", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = midGame((now) => {
        now.balls = 3;
        now.pitchNo = seed * 100;
      });
      expect(kind(game.pitch(VISITORS))).toBe("count30");
      const { pitchKey } = game.view();
      const told = game.send({ type: "set_one_pitch_modifier", payload: "take" });
      expect(told).toMatchObject({ onePitchModifier: "take", pendingDecision: null, pitchKey });
      game.pitch(VISITORS);
      const event = game.events().find((e) => e.kind === "pitch" && e.before.pitchKey === pitchKey);
      expect(event).toMatchObject({ kind: "pitch", swung: false });
    }
  });

  it("4, fixed on purpose: the computer's batters take on 3-0 and never swing", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = midGame((now) => {
        now.balls = 3;
        now.pitchNo = seed * 100;
      });
      const { pitchKey } = game.view();
      expect(game.pitch().decisionLog).toContain(`${pitchKey}:take:computer`);
      const event = game.events().find((e) => e.kind === "pitch" && e.before.pitchKey === pitchKey);
      expect(event).toMatchObject({ kind: "pitch", swung: false });
    }
  });

  it("5, same: a batter can protect the plate on 0-2", () => {
    const game = midGame((now) => {
      now.strikes = 2;
    });
    expect(kind(game.pitch(VISITORS))).toBe("count02");
    expect(game.send({ type: "set_one_pitch_modifier", payload: "protect" }).onePitchModifier).toBe(
      "protect",
    );
  });

  const walkSpot = (now: Situation) => {
    lateAndClose(now);
    now.outs = 2;
    now.bases[1] = runner("A3");
  };
  it("6, fixed on purpose: the fielding manager is asked about an intentional walk", () => {
    expect(kind(midGame(walkSpot).pitch(VISITORS))).toBeNull();
    const game = midGame(walkSpot);
    expect(kind(game.pitch(HOSTS))).toBe("ibb");
    const after = game.send({ type: "intentional_walk" });
    expect(after.baseRunnerIds).toEqual(["A5", "A3", null]);
    expect(game.log.at(-1)).toBe("Hosts manager issues an intentional walk.");
    expect(after.playLog.at(-1)).toMatchObject({ playerId: "A5", runs: 0 });
  });

  it.each([
    { name: "in the 6th", now: { inning: 6 }, offered: false },
    { name: "in the 7th", now: { inning: 7 }, offered: true },
    { name: "one out", now: { outs: 1 }, offered: false },
    { name: "batters ahead by one", now: { score: [3, 2] }, offered: true },
    { name: "batters ahead by two", now: { score: [4, 2] }, offered: false },
    { name: "batters behind by two", now: { score: [1, 3] }, offered: true },
    { name: "batters behind by three", now: { score: [0, 3] }, offered: false },
    { name: "first taken", now: { bases: [runner("A2"), runner("A3"), null] }, offered: false },
    { name: "nobody on", now: { bases: [null, null, null] }, offered: false },
  ])("6, same: the limits of the walk prompt: $name, $offered", ({ now: change, offered }) => {
    const game = midGame((now) => {
      walkSpot(now);
      Object.assign(now, change);
    });
    expect(kind(game.pitch(HOSTS))).toBe(offered ? "ibb" : null);
  });

  it("7, same: a pinch hitter is offered late, with a runner in scoring position", () => {
    expect(kind(midGame(pinchSpot).pitch(VISITORS))).toBe("pinch_hitter");
    const early = midGame((now) => {
      pinchSpot(now);
      now.inning = 6;
    });
    expect(kind(early.pitch(VISITORS))).not.toBe("pinch_hitter");
    const counted = midGame((now) => {
      pinchSpot(now);
      now.balls = 1;
    });
    expect(kind(counted.pitch(VISITORS))).not.toBe("pinch_hitter");
  });

  it("8, same: the pinch-hitter prompt ranks the bench and tells the matchup and tiredness", () => {
    const game = midGame((now) => {
      pinchSpot(now);
      now.teams[0].turns = { A5: 3 };
    });
    const asked = game.pitch(VISITORS).pendingDecision;
    if (asked?.kind !== "pinch_hitter") throw new Error("not asked");
    // As today: the left-hander's edge counts for more than a few points of contact.
    expect(asked.candidates.map(({ id }) => id)).toEqual(["A-bench2", "A-bench3", "A-bench1"]);
    expect(asked).toMatchObject({
      lineupIdx: 4,
      pitcherHandedness: "R",
      currentBatterMatchupDeltaPct: -5,
      currentBatterPlateAppearances: 3,
    });
    const lefty = asked.candidates.find(({ id }) => id === "A-bench2");
    expect(lefty).toMatchObject({ handedness: "L", matchupDeltaPct: 8, name: "A Bench 2" });
  });

  it("8, same: sending a pinch hitter up answers the prompt", () => {
    const game = midGame(pinchSpot);
    const { pitchKey } = game.pitch(VISITORS);
    game.send({
      type: "make_substitution",
      payload: { teamIdx: 0, kind: "batter", lineupIdx: 4, benchPlayerId: "A-bench2" },
    });
    const after = game.send({ type: "set_pinch_hitter_strategy", payload: "contact" });
    expect(after).toMatchObject({ pendingDecision: null, pinchHitterStrategy: "contact" });
    expect(after.lineupOrder[0][4]).toBe("A-bench2");
    expect(game.log.slice(-2)).toEqual([
      "Visitors: A Bench 2 in for A SS.",
      "Visitors manager: Pinch hitter in, playing contact strategy.",
    ]);
    expect(after.decisionLog).toEqual([`${pitchKey}:pinch:contact`]);
    expect(game.events().at(-1)).toMatchObject({ kind: "pinch_hitter", inId: "A-bench2" });
  });

  it.each(["contact", "patient", "power", "aggressive", "balanced"])(
    "9, same: with nobody left on the bench the batter can hit by the %s style",
    (style) => {
      const game = midGame((now) => {
        pinchSpot(now);
        now.teams[0].bench = [];
      });
      expect(game.pitch(VISITORS).pendingDecision).toMatchObject({ candidates: [] });
      const after = game.send({ type: "set_pinch_hitter_strategy", payload: style });
      expect(after).toMatchObject({ pendingDecision: null, pinchHitterStrategy: style });
      expect(game.log.at(-1)).toBe(`Visitors manager: A SS hits with the ${style} strategy.`);
    },
  );

  it("10, same: the shift is off by default and asked once a half inning at 0-0", () => {
    expect(kind(midGame().pitch(HOSTS))).toBeNull();
    const decisionValues = settings({ defensiveShiftEnabled: true });
    const game = midGame();
    expect(kind(game.pitch({ ...HOSTS, decisionValues }))).toBe("defensive_shift");
    const on = game.send({ type: "set_defensive_shift", payload: true });
    expect(on).toMatchObject({ defensiveShift: true, defensiveShiftOffered: true });
    expect(game.log.at(-1)).toBe(
      "Hosts manager: Defensive shift on. The infield moves to the pull side.",
    );
    const more: string[] = [];
    playWhile(
      game,
      { ...HOSTS, decisionValues },
      (view) => view.atBat === 0,
      (one) => more.push(one),
    );
    expect(more).not.toContain("defensive_shift");
    expect(game.view().defensiveShift).toBe(false);
  });

  it("11, same: a walk and a steal are never on offer at once", () => {
    const offered = new Set<string | null>();
    for (const outs of [0, 1, 2])
      for (const base of [0, 1]) {
        const asked = [VISITORS, HOSTS].map((choices) => {
          const game = midGame((now) => {
            lateAndClose(now);
            now.outs = outs;
            now.bases[base] = runner("A1");
          }, true);
          return kind(game.pitch(choices));
        });
        expect(asked).not.toEqual(["steal", "ibb"]);
        expect(asked[0]).not.toBe("ibb");
        expect(asked[1]).not.toBe("steal");
        for (const one of asked) offered.add(one);
      }
    // Both do come up, only never together.
    expect([...offered]).toEqual(expect.arrayContaining(["steal", "ibb"]));
  });

  it("12, same: steal comes before pinch hitter, and pinch hitter before bunt", () => {
    const everything = () =>
      midGame((now) => {
        lateAndClose(now);
        now.bases[0] = runner("A1");
        now.bases[2] = runner("A3");
      }, true);
    expect(kind(everything().pitch(VISITORS))).toBe("steal");
    const noSteal = settings({ stealEnabled: false });
    expect(kind(everything().pitch({ ...VISITORS, decisionValues: noSteal }))).toBe("pinch_hitter");
    const onlyBunt = settings({ stealEnabled: false, pinchHitterEnabled: false });
    expect(kind(everything().pitch({ ...VISITORS, decisionValues: onlyBunt }))).toBe("bunt");
  });

  it("13, same: after one answer the same batter isn't asked again", () => {
    const game = midGame((now) => {
      now.inning = 6;
      now.bases[0] = runner("A1");
    }, true);
    expect(kind(game.pitch(VISITORS))).toBe("steal");
    const { batterIndex } = game.send({ type: "skip_decision" });
    const more: string[] = [];
    const sameBatter = (view: State) => view.atBat === 0 && view.batterIndex[0] === batterIndex[0];
    // The pitch that brings up the next batter may not ask anything yet.
    playWhile(game, VISITORS, sameBatter, (one) => more.push(one));
    expect(more).toEqual([]);
  });

  it("14, same: the pitch after an intentional walk brings no batting prompt", () => {
    const walked = () => {
      const game = midGame(walkSpot);
      game.pitch(HOSTS);
      expect(game.send({ type: "intentional_walk" }).baseRunnerIds).toEqual(["A5", "A3", null]);
      return game;
    };
    // A walk needs two outs and the batting prompts fewer, so take one off the board.
    const game = walked();
    game.arrange((now) => (now.outs = 1));
    expect(kind(game.pitch(VISITORS))).toBeNull();
    const without = walked();
    without.arrange((now) => {
      now.outs = 1;
      now.asked = ["met"];
    });
    expect(kind(without.pitch(VISITORS))).toBe("pinch_hitter");
  });
});

describe("waiting", () => {
  it("15, same: nothing moves while a prompt is open", () => {
    const game = midGame(stealSpot, true);
    const asked = game.pitch(VISITORS);
    for (let i = 0; i < 20; i++) expect(game.pitch(VISITORS)).toBe(asked);
  });

  it("20, same: an answer to a question that isn't open does nothing", () => {
    const game = midGame(stealSpot, true);
    const asked = game.pitch(VISITORS);
    for (const action of [
      { type: "bunt_attempt" },
      { type: "intentional_walk" },
      { type: "set_one_pitch_modifier", payload: "take" },
      { type: "set_pinch_hitter_strategy", payload: "power" },
      { type: "set_defensive_shift", payload: true },
    ])
      expect(game.send(action)).toBe(asked);
    const answered = game.send({ type: "skip_decision" });
    expect(game.send({ type: "steal_attempt", payload: { base: 0, successPct: 80 } })).toBe(
      answered,
    );
  });
});

describe("settings", () => {
  it("22, same: Manager Mode and the managed team can change in the middle of a game", () => {
    const game = midGame(stealSpot, true);
    expect(kind(game.pitch(VISITORS))).toBe("steal");
    expect(kind(game.send(applyChoices({ ...WATCHING, managerMode: false })))).toBeNull();
    expect(game.session().running.game.held).toEqual([]);
    game.send(applyChoices({ ...WATCHING, ...HOSTS }));
    expect(game.session().running.game.held).toEqual(["1:manager"]);
  });

  it.each(["balanced", "aggressive", "patient", "contact", "power"] as const)(
    "23, same: the %s strategy can be chosen in the middle of a game",
    (strategy) => {
      const game = midGame();
      game.pitch(VISITORS);
      game.send(applyChoices({ ...WATCHING, ...VISITORS, strategy }));
      expect(game.session().running.game.now.teams[0].strategy).toBe(strategy);
    },
  );

  it("24, same: a steal is offered only above the chosen chance", () => {
    const shown = midGame(stealSpot, true).pitch(VISITORS).pendingDecision;
    const pct = shown?.kind === "steal" ? shown.successPct : 0;
    const offeredAt = (stealMinOfferPct: number) =>
      kind(
        midGame(stealSpot, true).pitch({
          ...VISITORS,
          decisionValues: settings({ stealMinOfferPct }),
        }),
      );
    expect(offeredAt(pct - 1)).toBe("steal");
    expect(offeredAt(pct)).toBeNull();
  });

  it("24, same: the computer has a steal threshold of its own", () => {
    const attempts = (stealMinOfferPct: number, aiStealThreshold: number) => {
      const game = midGame(computerStealSpot, true);
      game.pitch({ decisionValues: settings({ stealMinOfferPct, aiStealThreshold }) });
      return game.log.filter((line) => line.startsWith("Steal attempt")).length;
    };
    expect(attempts(99, 65)).toBe(1);
    expect(attempts(99, 98)).toBe(0);
    // It can't be more careful than what its rival is offered.
    expect(attempts(65, 98)).toBe(1);
  });

  it.each([
    { name: "steal", off: { stealEnabled: false }, spot: stealSpot, who: VISITORS },
    {
      name: "pinch_hitter",
      off: { pinchHitterEnabled: false },
      spot: pinchSpot,
      who: VISITORS,
    },
    {
      name: "ibb",
      off: { ibbEnabled: false },
      spot: (now: Situation) => {
        pinchSpot(now);
        now.outs = 2;
      },
      who: HOSTS,
    },
    {
      name: "bunt",
      off: { buntEnabled: false },
      spot: (now: Situation) => {
        now.inning = 6;
        now.bases[0] = runner("A3");
      },
      who: VISITORS,
    },
  ])("25, same: $name can be switched off", ({ name, off, spot, who }) => {
    // Stealing is asked about first, so it is off for the others.
    const others = { stealEnabled: name === "steal" };
    const on = { ...who, decisionValues: settings(others) };
    expect(kind(midGame(spot, name === "steal").pitch(on))).toBe(name);
    const decisionValues = settings({ ...others, ...off });
    expect(kind(midGame(spot, name === "steal").pitch({ ...who, decisionValues }))).not.toBe(name);
  });

  it("26, same: the slider says how soon the computer changes pitchers", () => {
    const changedAt = (aiPitchingChangeAggressiveness: number, pitches: number) => {
      const game = midGame((now) => {
        now.inning = 7;
        now.asked = [];
        now.teams[1].pitches = pitches;
        now.teams[1].battersFaced = Math.round(pitches / 4);
      });
      game.pitch({ decisionValues: settings({ aiPitchingChangeAggressiveness }) });
      return game.log.some((line) => line.includes("now pitching"));
    };
    expect(changedAt(100, 80)).toBe(true);
    expect(changedAt(0, 80)).toBe(false);
    expect(changedAt(0, 130)).toBe(true);
  });
});

const swap = (lineupIdx: number, benchPlayerId: string, more = {}) => ({
  type: "make_substitution",
  payload: { teamIdx: 0, kind: "batter", lineupIdx, benchPlayerId, strategy: "balanced", ...more },
});

describe("substitutions", () => {
  it("29, same: a batter can be replaced in the middle of the count", () => {
    const game = midGame((now) => {
      now.balls = 2;
      now.strikes = 1;
    });
    const after = game.send(swap(4, "A-bench1"));
    expect(after).toMatchObject({ balls: 2, strikes: 1 });
    expect(after.lineupOrder[0][4]).toBe("A-bench1");
    expect(game.log.at(-1)).toBe("Visitors: A Bench 1 in for A SS.");
  });

  it("29, same: several changes can be made between two pitches", () => {
    const game = midGame();
    game.send(swap(0, "A-bench1"));
    game.send(swap(1, "A-bench2"));
    const after = game.send(swap(2, "A-bench3"));
    expect(after.lineupOrder[0].slice(0, 3)).toEqual(["A-bench1", "A-bench2", "A-bench3"]);
    expect(after.pitchKey).toBe(1);
  });

  it("30, same: nobody who left the game comes back", () => {
    const game = midGame();
    const after = game.send(swap(0, "A-bench1"));
    expect(after.substitutedOut[0]).toEqual(["A1"]);
    expect(after.rosterBench[0]).toContain("A1");
    const lines = game.log.length;
    expect(game.send(swap(1, "A1"))).toBe(after);
    expect(game.log).toHaveLength(lines);
  });

  it("31, same: pitchers change at any time, and only relievers come in", () => {
    const game = midGame();
    const change = (pitcherIdx: number) =>
      game.send({
        type: "make_substitution",
        payload: { teamIdx: 1, kind: "pitcher", pitcherIdx },
      });
    const before = game.view();
    expect(change(4)).toBe(before);
    const after = change(2);
    expect(after.activePitcherIdx).toEqual([0, 2]);
    expect(after).toMatchObject({ pitcherPitchCount: [0, 0], pitcherBattersFaced: [0, 0] });
    expect(after.substitutedOut[1]).toEqual(["H-arm1"]);
    expect(after.pitcherGameLog[1].map((line) => line.pitcherId)).toEqual(["H-arm1", "H-arm3"]);
    expect(game.log.at(-1)).toBe("Hosts manager: H Arm 3 now pitching.");
    expect(change(0)).toBe(after);
  });

  it("32, same: a change elsewhere leaves the open prompt, and its countdown, alone", () => {
    const game = midGame(stealSpot, true);
    const { pendingDecision } = game.pitch(VISITORS);
    const after = game.send(swap(7, "A-bench1"));
    expect(after.lineupOrder[0][7]).toBe("A-bench1");
    expect(after.pendingDecision).toBe(pendingDecision);
  });

  it("32, same: the lineup panel can answer the pinch-hitter prompt, with no style", () => {
    const game = midGame(pinchSpot);
    game.pitch(VISITORS);
    const after = game.send(swap(4, "A-bench1"));
    expect(after).toMatchObject({ pendingDecision: null, pinchHitterStrategy: null });
    expect(game.log.at(-1)).toBe("Visitors: A Bench 1 in for A SS.");
  });

  it("32, same: a used bench player leaves an open pinch-hitter prompt", () => {
    const game = midGame(pinchSpot);
    game.pitch(VISITORS);
    const asked = game.send(swap(8, "A-bench1")).pendingDecision;
    if (asked?.kind !== "pinch_hitter") throw new Error("not asked");
    expect(asked.candidates.map(({ id }) => id).sort()).toEqual(["A-bench2", "A-bench3"]);
  });

  it("33, same: batters faced count up for the marks at 12 and 18", () => {
    const game = startNewEngineGame(3);
    playWhile(game, HOSTS, (view) => view.pitcherBattersFaced[1] < 12);
    expect(game.view().pitcherBattersFaced[1]).toBeGreaterThanOrEqual(12);
    expect(game.view().pitcherBattersFaced[1]).toBe(
      Object.values(game.view().batterPlateAppearances[0]).reduce((a, b) => a + b, 0),
    );
  });

  it("a pinch runner takes over the base, and the steal is asked again for them", () => {
    const game = midGame(stealSpot, true);
    game.pitch(VISITORS);
    game.send({ type: "skip_decision" });
    const after = game.send(swap(0, "A-bench1", { runnerId: "A1" }));
    expect(after.baseRunnerIds).toEqual(["A-bench1", null, null]);
    expect(game.log.at(-1)).toBe("Visitors: A Bench 1 in to run for A C at 1st.");
    expect(game.events().at(-1)).toMatchObject({ kind: "pinch_runner", base: 0, outId: "A1" });
    const decisionValues = settings({ stealMinOfferPct: 1 });
    const asked = game.pitch({ ...VISITORS, decisionValues });
    expect(kind(asked)).toBe("steal");
    const { open } = game.session().running.game;
    expect(open?.context).toMatchObject({ runner: "A-bench1" });
  });

  it("a pinch runner sent in while the steal is asked keeps the question, at their own odds", () => {
    const game = midGame(stealSpot, true);
    const decisionValues = settings({ stealMinOfferPct: 72 });
    const first = game.pitch({ ...VISITORS, decisionValues }).pendingDecision;
    const after = game.send(swap(0, "A-bench1", { runnerId: "A1" }));
    const second = after.pendingDecision;
    if (first?.kind !== "steal" || second?.kind !== "steal") throw new Error("not asked");
    expect(second.successPct).toBeLessThan(first.successPct);
    expect(after.baseRunnerIds).toEqual(["A-bench1", null, null]);
    game.send({ type: "steal_attempt", payload: second });
    expect(game.log).toContain("Steal attempt from 1st...");
  });

  it("a pinch runner for someone who has left the bases changes nothing", () => {
    const game = midGame();
    const before = game.view();
    expect(game.send(swap(0, "A-bench1", { runnerId: "A1" }))).toBe(before);
  });
});

describe("computer manager", () => {
  it("34, same: it picks a strategy from the situation", () => {
    const styles = new Set<string>();
    const game = startNewEngineGame(8);
    game.playOut(() => styles.add(game.session().running.game.now.teams[0].strategy));
    expect(styles.size).toBeGreaterThan(1);
  });

  it("35, fixed on purpose: the same situation always brings the same decision", () => {
    const play = (seed: number) => {
      const game = midGame((now) => {
        computerStealSpot(now);
        now.pitchNo = seed * 100;
      }, true);
      game.pitch({ decisionValues: settings({ aiStealThreshold: 65 }) });
      return game.view().decisionLog;
    };
    const first = play(1);
    expect(first.some((entry) => entry.includes(":steal:0:"))).toBe(true);
    for (let seed = 2; seed < 12; seed++) expect(play(seed)).toEqual(first);
  });

  it.each([
    {
      name: "bunts",
      off: { stealEnabled: false, pinchHitterEnabled: false },
      spot: (now: Situation) => {
        lateAndClose(now);
        now.bases[0] = runner("A9");
        now.teams[0].up = 0;
      },
      logged: "bunt",
      told: ["Batter squares to bunt...", "The manager: sacrifice bunt in close late game."],
    },
    {
      name: "walks a dangerous batter",
      off: {},
      spot: (now: Situation) => {
        lateAndClose(now);
        Object.assign(now, { outs: 2, score: [3, 2] });
        now.bases[1] = runner("A3");
      },
      logged: "ibb",
      told: [
        "Hosts manager issues an intentional walk.",
        "The manager: intentional walk to set up the force out.",
      ],
    },
    {
      name: "shifts",
      off: { defensiveShiftEnabled: true },
      spot: () => {},
      logged: "shift:on",
      told: ["Hosts manager: Defensive shift on. The infield moves to the pull side."],
    },
    {
      name: "protects the plate",
      off: {},
      spot: (now: Situation) => {
        now.strikes = 2;
      },
      logged: "protect",
      told: [],
    },
  ])("35 and 39, same: the computer $name", ({ off, spot, logged, told }) => {
    const game = midGame(spot);
    const { pitchKey } = game.view();
    const after = game.pitch({ decisionValues: settings(off) });
    expect(after.decisionLog).toContain(`${pitchKey}:${logged}:computer`);
    expect(game.log).toEqual(expect.arrayContaining(told));
  });

  it("35: a game with the same seed and the same answers brings the same moves by the computer", () => {
    const seeds = [1, 2, 3, 4];
    let moves = 0;
    let reactions = 0;
    for (const seed of seeds) {
      const first = playAgainstComputer(seed, "pass");
      expect(playAgainstComputer(seed, "pass", 99).whole).toEqual(first.whole);
      moves += first.computer.length;
      // It reacts to what happens, so other answers can bring other moves, the same ones each time.
      const other = playAgainstComputer(seed, "yes");
      expect(playAgainstComputer(seed, "yes", 99).whole).toEqual(other.whole);
      if (other.computer.join() !== first.computer.join()) reactions++;
    }
    expect(moves).toBeGreaterThan(seeds.length);
    expect(reactions).toBeGreaterThan(0);
  });

  it("35, reported: the computer never sends a pinch hitter up and then has them bunt", () => {
    let sent = 0;
    const decisionValues = settings({ stealEnabled: false });
    for (let up = 0; up < 9; up++)
      for (const score of [
        [2, 2],
        [2, 3],
      ] as [number, number][])
        for (let pitchNo = 100; pitchNo < 400; pitchNo += 100) {
          const { playerOverrides } = makeNewEngineTeams();
          const [away] = playerOverrides;
          // The batter due up is the worst in the lineup, and the bench only a little better.
          for (let slot = 1; slot <= 9; slot++) away[`A${slot}`].contactMod = 20;
          away[`A${up + 1}`].contactMod = -20;
          const game = startNewEngineGame(5, { playerOverrides });
          game.pitch();
          game.arrange((now) => {
            Object.assign(now, { inning: 8, batting: 0, outs: 0, balls: 0, strikes: 0, score });
            Object.assign(now, { pitchNo, asked: ["met"] });
            now.bases = [runner(`A${((up + 7) % 9) + 1}`), runner(`A${((up + 6) % 9) + 1}`), null];
            now.teams[0].up = up;
          });
          const batter = game.view().lineupOrder[0][up];
          game.pitch({ decisionValues });
          const hitter = game.view().lineupOrder[0][up];
          expect(hitter).not.toBe(batter);
          sent++;
          for (let i = 0; i < 50 && game.view().batterIndex[0] === up; i++)
            game.pitch({ decisionValues });
          expect(game.view().batterIndex[0]).not.toBe(up);
          expect(game.log).not.toContain("Batter squares to bunt...");
        }
    expect(sent).toBe(54);
  });

  it("36, same: it brings in a reliever and says why", () => {
    const game = midGame((now) => {
      now.asked = [];
      now.teams[1].pitches = 130;
      now.teams[1].battersFaced = 30;
    });
    const after = game.pitch();
    expect(after.activePitcherIdx[1]).toBeGreaterThan(0);
    expect(
      game.log.some((line) =>
        /^Hosts manager: H Arm [234] now pitching \(pitcher fatigue becoming a concern\)\.$/.test(
          line,
        ),
      ),
    ).toBe(true);
    expect(after.decisionLog.some((entry) => entry.endsWith(":computer"))).toBe(true);
  });

  it("37, same: pitches tire a pitcher and turns at bat tire a hitter", () => {
    const game = startNewEngineGame(4);
    for (let i = 0; i < 40; i++) game.pitch({ decisionValues: NOTHING });
    const { pitcherPitchCount, batterPlateAppearances } = game.view();
    expect(pitcherPitchCount[0] + pitcherPitchCount[1]).toBe(40);
    const turns = batterPlateAppearances.flatMap((team) => Object.values(team));
    expect(Math.max(...turns)).toBeGreaterThan(0);
  });

  it("37, same: a tired hitter misses more, and a tired pitcher throws slower", () => {
    const game = midGame();
    const pitchesWith = (turns: number, pitches: number) => {
      let [misses, flight] = [0, 0];
      for (let pitchNo = 1; pitchNo <= 1000; pitchNo++) {
        const from = structuredClone(game.session().running.game);
        from.now.pitchNo = pitchNo;
        from.now.teams[0].turns = { A5: turns };
        from.now.teams[1].pitches = pitches;
        for (const e of advance(from, { until: "pitch" }).events) {
          if (e.type === "pitch") flight += e.flight.arrives;
          if (e.type === "call" && e.call === "swingingStrike") misses++;
        }
      }
      return { misses, flight };
    };
    const fresh = pitchesWith(0, 0);
    expect(pitchesWith(3, 0)).toEqual(fresh);
    expect(pitchesWith(11, 0).misses).toBeGreaterThan(fresh.misses);
    expect(pitchesWith(0, 120).flight).toBeGreaterThan(fresh.flight);
  });
});

describe("records", () => {
  it("38, fixed on purpose: the log has the computer's moves and unprompted changes too", () => {
    const game = midGame(computerStealSpot, true);
    game.pitch({ decisionValues: settings({ aiStealThreshold: 65 }) });
    expect(game.view().decisionLog[0]).toMatch(/^1:steal:0:\d+:computer$/);
    game.send(swap(7, "A-bench1"));
    expect(game.view().decisionLog.at(-1)).toMatch(/^\d+:sub:bat:A8:A-bench1$/);
  });

  it("38, same: skipping a prompt is logged", () => {
    const game = midGame(stealSpot, true);
    game.pitch(VISITORS);
    expect(game.send({ type: "skip_decision" }).decisionLog).toEqual(["1:skip"]);
  });

  it("38, fixed on purpose: a prompt that ran out of time is logged as that", () => {
    const game = midGame(stealSpot, true);
    game.pitch(VISITORS);
    const after = game.send({ type: "skip_decision", payload: { timedOut: true } });
    expect(after.decisionLog).toEqual(["1:skip:timeout"]);
  });

  it("39, same: a computer's steal is told, then explained", () => {
    const game = midGame(computerStealSpot, true);
    game.pitch({ decisionValues: settings({ aiStealThreshold: 65 }) });
    const lines = game.log.slice(game.log.indexOf("Steal attempt from 1st..."));
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.at(-1)).toBe("The manager: high-percentage steal opportunity.");
  });
});
