import type { GameAction, State } from "@feat/gameplay/context/index";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import { applyChoices, type ManagerChoices } from "@feat/gameplay/context/newEngine";

import { makeNewEngineTeams, type NewEngineGame, startNewEngineGame } from "./newEngine";

/** The manager's own dice, so that a game with a lost order can be played again. */
const dice = (seed: number) => {
  let state = seed;
  return (sides: number): number => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return Math.floor((state / 2 ** 32) * sides);
  };
};

const pick = <T>(roll: (sides: number) => number, from: readonly T[]): T => from[roll(from.length)];

type Pending = NonNullable<State["pendingDecision"]>;
/** Every answer that a manager can give, but for letting it pass. */
export const answersTo = (decision: Pending): GameAction[] => {
  const pitch = (payload: string) => ({ type: "set_one_pitch_modifier", payload });
  switch (decision.kind) {
    case "steal":
      return [{ type: "steal_attempt", payload: decision }];
    case "bunt":
      return [{ type: "bunt_attempt", payload: { strategy: "balanced" } }];
    case "ibb":
      return [{ type: "intentional_walk" }];
    case "count30":
      return [pitch("take"), pitch("swing")];
    case "count02":
      return [pitch("protect"), pitch("normal")];
    case "pinch_hitter":
      return ["contact", "patient", "power", "aggressive", "balanced"].map((payload) => ({
        type: "set_pinch_hitter_strategy",
        payload,
      }));
    case "defensive_shift":
      return [true, false].map((payload) => ({ type: "set_defensive_shift", payload }));
    default:
      return [];
  }
};

/** What has to be true of the game right after an answer. */
const showsIn = (action: GameAction, before: State, after: State, lines: string[]): boolean => {
  const { payload } = action as { payload?: unknown };
  switch (action.type) {
    case "steal_attempt":
      return lines.some((line) => line.startsWith("Steal attempt from"));
    case "bunt_attempt":
      return lines.includes("Batter squares to bunt...");
    case "intentional_walk":
      return lines.some((line) => line.endsWith("manager issues an intentional walk."));
    case "set_one_pitch_modifier":
      return payload === "normal"
        ? after.decisionLog.at(-1) === `${before.pitchKey}:normal`
        : after.onePitchModifier === payload;
    case "set_pinch_hitter_strategy":
      return after.pinchHitterStrategy === payload;
    case "set_defensive_shift":
      return after.defensiveShift === payload;
    default:
      return after.pitchKey === before.pitchKey;
  }
};

/** Swaps somebody for somebody else and tells whether that shows. Null with nobody to bring in. */
const substitute = (
  game: NewEngineGame,
  side: 0 | 1,
  roll: (sides: number) => number,
): boolean | null => {
  const { lineupOrder, rosterBench, rosterPitchers, substitutedOut, activePitcherIdx } =
    game.view();
  const { atBat, baseRunnerIds } = game.view();
  const gone = substitutedOut[side];
  const arms = rosterPitchers[side].filter(
    (id, i) => i !== activePitcherIdx[side] && !gone.includes(id) && !/arm[15]$/.test(id),
  );
  if (roll(2) === 0 && arms.length > 0) {
    const pitcherIdx = rosterPitchers[side].indexOf(pick(roll, arms));
    const after = game.send({
      type: "make_substitution",
      payload: { teamIdx: side, kind: "pitcher", pitcherIdx },
    });
    return after.activePitcherIdx[side] === pitcherIdx;
  }
  const bench = rosterBench[side].filter((id) => !gone.includes(id));
  if (bench.length === 0) return null;
  const benchPlayerId = pick(roll, bench);
  const base = atBat === side ? baseRunnerIds.findIndex((id) => id !== null) : -1;
  const runnerId = base >= 0 && roll(2) === 0 ? baseRunnerIds[base]! : undefined;
  const lineupIdx = runnerId ? lineupOrder[side].indexOf(runnerId) : roll(9);
  const out = lineupOrder[side][lineupIdx];
  const after = game.send({
    type: "make_substitution",
    payload: {
      ...{ teamIdx: side, kind: "batter", lineupIdx, benchPlayerId, strategy: "balanced" },
      ...(runnerId && { runnerId }),
    },
  });
  if (runnerId && after.baseRunnerIds[base] !== benchPlayerId) return false;
  return (
    after.lineupOrder[side][lineupIdx] === benchPlayerId && after.substitutedOut[side].includes(out)
  );
};

/**
 * Plays one whole game with a manager who answers every question and makes changes all the time.
 * Returns how many orders were given, and adds each one that didn't show in the game to `lost`.
 */
export const playRestlessly = (seed: number, lost: string[]): number => {
  const roll = dice(seed);
  const teams = makeNewEngineTeams();
  teams.playerOverrides.flatMap(Object.values).forEach((player, i) => {
    if (i % 2 === 0) player.speedMod = 20;
  });
  const game = startNewEngineGame(seed, teams);
  const choices: ManagerChoices = {
    managerMode: true,
    managedTeam: (seed % 2) as 0 | 1,
    strategy: "balanced",
    decisionValues: {
      ...DEFAULT_MANAGER_DECISION_VALUES,
      stealMinOfferPct: 65,
      defensiveShiftEnabled: true,
    },
  };
  let orders = 0;
  const check = (what: string, shown: boolean) => {
    orders++;
    if (!shown) lost.push(`seed ${seed}, pitch ${game.view().pitchKey}: ${what}`);
  };
  for (let i = 0; i < 4000 && !game.view().gameOver; i++) {
    const before = game.view();
    if (roll(40) === 0) {
      const shown = substitute(game, choices.managedTeam, roll);
      if (shown !== null) check("substitution", shown);
    }
    if (roll(60) === 0) {
      const stealMinOfferPct = 65 + roll(30);
      choices.decisionValues = {
        ...choices.decisionValues,
        stealMinOfferPct,
        buntEnabled: roll(2) === 0,
        pinchHitterEnabled: roll(4) > 0,
      };
      game.send(applyChoices(choices));
      const { settings } = game.session().running.game.now.teams[choices.managedTeam];
      const { buntEnabled, pinchHitterEnabled } = choices.decisionValues;
      check(
        "settings",
        Math.floor(settings.stealAt * 100) === stealMinOfferPct &&
          settings.bunt === buntEnabled &&
          settings.pinchHitter === pinchHitterEnabled,
      );
    }
    if (roll(60) === 0) {
      const { strategy } = choices;
      choices.strategy = pick(roll, ["balanced", "aggressive", "patient", "contact", "power"]);
      game.pitch(choices);
      const { now } = game.session().running.game;
      if (choices.strategy !== strategy)
        check("strategy", now.teams[choices.managedTeam].strategy === choices.strategy);
      continue;
    }
    const { pendingDecision, decisionLog } = game.view();
    if (!pendingDecision) {
      const { pitchKey } = game.pitch(choices);
      const { pendingDecision: asked } = game.view();
      if (pitchKey === before.pitchKey && !asked) lost.push(`seed ${seed}: the game stood still`);
      continue;
    }
    const action = pick(roll, [...answersTo(pendingDecision), { type: "skip_decision" }]);
    const said = game.log.length;
    const asked = game.view();
    const after = game.send(action);
    const logged = after.decisionLog.length > decisionLog.length;
    const shown = showsIn(action, asked, after, game.log.slice(said));
    check(
      `${pendingDecision.kind} answered with ${action.type} ${JSON.stringify(action.payload)}`,
      logged && shown && after.pendingDecision !== pendingDecision,
    );
  }
  if (!game.view().gameOver) lost.push(`seed ${seed}: never ended`);
  return orders;
};
