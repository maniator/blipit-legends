import getRandomInt from "@feat/gameplay/utils/getRandomInt";
import { Hit } from "@shared/constants/hitTypes";
import { random } from "@shared/utils/rng";
import { generateRoster } from "@shared/utils/roster";

import { advanceRunners } from "./advanceRunners";
import type { HitPitch, PlayResult } from "./ballInPlay";
import { buildPlayInput, describePlay, resolveBallInPlay, toBattedBallRecord } from "./ballInPlay";
import type { DecisionType, OnePitchModifier } from "./decisionTypes";
import {
  countUnearnedRuns,
  missedOutsAfter,
  passUnearnedStatus,
  runnersGone,
  unearnedStatusOf,
} from "./earnedRuns";
import type { PlayLogEntry } from "./gameLogTypes";
import type { State } from "./gameStateTypes";
import { updateActivePitcherLog } from "./pitcherLog";
import type { BattedBallType } from "./pitchSimulation";
import { computeFatigueFactor } from "./pitchSimulation";
import {
  incrementBatterPlateAppearances,
  incrementPitcherFatigue,
  nextBatter,
  playerOut,
  reachOnError,
} from "./playerOut";
import type { Strategy } from "./playerTypes";
import { resolveBatterPlayerId } from "./resolveBatterPlayerId";
import { ZERO_MODS } from "./resolvePlayerMods";
import { stratMod } from "./strategy";

// Vivid hit callouts — logged before processConfirmedHit (by callers).
const HIT_CALLOUTS: Record<Hit, string> = {
  [Hit.Single]: "He lines it into the outfield — base hit!",
  [Hit.Double]: "Into the gap — that's a double!",
  [Hit.Triple]: "Deep drive to the warning track — he's in with a triple!",
  [Hit.Homerun]: "That ball is GONE — home run!",
  [Hit.Walk]: "",
};

/**
 * Look up the speedMod for a player by their ID from both team's resolved mods.
 * Returns 0 if the player is not found (stock teams / no overrides).
 */
const getSpeedMod = (state: State, playerId: string | null | undefined): number => {
  if (!playerId) return 0;
  return (
    state.resolvedMods?.[0]?.[playerId]?.speedMod ??
    state.resolvedMods?.[1]?.[playerId]?.speedMod ??
    0
  );
};

/**
 * Handle a ground ball out. Implements three scenarios:
 *   1. Double play — runner on 1st with <2 outs, conditions right: two outs recorded.
 *   2. Fielder's choice — runner on 1st with <2 outs, DP not turned: lead runner out, batter safe.
 *   3. Simple ground out — no force play: batter thrown out at 1st.
 *
 * DP probability is context-aware: slow batter and slow runner increase DP likelihood;
 * fast batter or fast runner reduce it.
 */
const handleGrounder = (state: State, log: (msg: string) => void, pitchKey: number): State => {
  const { baseLayout, outs } = state;
  const groundedState = { ...state, pitchKey, hitType: undefined as Hit | undefined };

  // Batter identity — needed to assign runner ID when batter reaches on FC.
  const battingTeam = state.atBat as 0 | 1;
  const batterSlotIdx = state.batterIndex[battingTeam];
  const batterId = resolveBatterPlayerId(state, battingTeam, batterSlotIdx);

  if (baseLayout[0] && outs < 2) {
    // Context-aware DP probability: base 55%, adjusted by batter and runner speed.
    const batterSpeedMod = getSpeedMod(state, batterId);
    const runnerSpeedMod = getSpeedMod(state, state.baseRunnerIds?.[0]);
    // Faster players reduce DP chance; slower players increase it.
    const dpChance = Math.max(
      20,
      Math.min(80, 55 - Math.round(batterSpeedMod / 2) - Math.round(runnerSpeedMod / 2)),
    );

    if (getRandomInt(100) < dpChance) {
      // 6-4-3 / 5-4-3 double play: runner from 1st forced out at 2nd, batter out at 1st.
      log("Ground ball to the infield — double play!");
      const dpBase: [number, number, number] = [0, baseLayout[1], baseLayout[2]];
      // Clear the runner ID from 1st (they were forced out); batter is also out.
      const dpRunnerIds = [...(state.baseRunnerIds ?? [null, null, null])] as [
        string | null,
        string | null,
        string | null,
      ];
      dpRunnerIds[0] = null;
      // First out: runner from 1st forced out at 2nd (no lineup advance yet).
      const afterFirst = playerOut(
        {
          ...groundedState,
          baseLayout: dpBase,
          baseRunnerIds: dpRunnerIds,
          missedOuts: missedOutsAfter(state, [state.baseRunnerIds?.[0] ?? null]),
        },
        log,
      );
      // Second out: batter thrown out at 1st, at-bat is over (advance lineup).
      return playerOut(afterFirst, log, true);
    }
    log("Ground ball to the infield — fielder's choice.");
    const fcBase: [number, number, number] = [1, 0, 0];
    let runsScored = 0;
    if (baseLayout[1] && baseLayout[2]) runsScored = 1;
    if (baseLayout[1]) fcBase[2] = 1;
    if (baseLayout[2] && !baseLayout[1]) fcBase[2] = 1;
    const newScore: [number, number] = [state.score[0], state.score[1]];
    newScore[state.atBat] += runsScored;
    if (runsScored > 0) log("One run scores!");
    // Lead runner (1st) is forced out; batter reaches 1st safely — place batter's ID there.
    const oldRunnerIds =
      state.baseRunnerIds ?? ([null, null, null] as [string | null, string | null, string | null]);
    const fcRunnerIds: [string | null, string | null, string | null] = [batterId, null, null];
    if (baseLayout[1]) fcRunnerIds[2] = oldRunnerIds[1];
    if (baseLayout[2] && !baseLayout[1]) fcRunnerIds[2] = oldRunnerIds[2];
    const pitchingTeam = (1 - (state.atBat as number)) as 0 | 1;
    const pitcherGameLog =
      runsScored > 0
        ? updateActivePitcherLog(state.pitcherGameLog ?? [[], []], pitchingTeam, (entry) => ({
            ...entry,
            runsAllowed: entry.runsAllowed + runsScored,
            unearnedRuns:
              (entry.unearnedRuns ?? 0) +
              countUnearnedRuns(state, {
                runs: runsScored,
                scorerIds: runnersGone([null, null, oldRunnerIds[2]], fcRunnerIds),
                outsOnPlay: 1,
              }),
          }))
        : state.pitcherGameLog;
    const afterRuns = addInningRuns(
      {
        ...groundedState,
        baseLayout: fcBase,
        baseRunnerIds: fcRunnerIds,
        ...passUnearnedStatus(state, {
          forcedOutId: oldRunnerIds[0],
          batterId,
        }),
        score: newScore,
        pitcherGameLog,
      },
      runsScored,
    );
    // Batter reaches 1st safely; at-bat complete, so advance lineup.
    return playerOut(afterRuns, log, true);
  }

  log("Ground ball to the infield — out at first.");
  return playerOut(groundedState, log, true);
};

/** Accumulate runs into the sparse inningRuns array for the current team/inning. */
export const addInningRuns = (state: State, runs: number): State => {
  if (runs === 0) return state;
  const idx = state.inning - 1;
  const newInningRuns: [number[], number[]] = [[...state.inningRuns[0]], [...state.inningRuns[1]]];
  newInningRuns[state.atBat as 0 | 1][idx] = (newInningRuns[state.atBat as 0 | 1][idx] ?? 0) + runs;
  return { ...state, inningRuns: newInningRuns };
};

/**
 * Records a hit or walk in the books and brings up the next batter. The runners
 * have already moved and the runs are already on the board.
 */
const completeHit = (
  state: State,
  { type, runs, rbi }: { type: Hit; runs: number; rbi: number },
): State => {
  const battingTeam = state.atBat;
  const pitchingTeam = (1 - battingTeam) as 0 | 1;
  const batterSlotIdx = state.batterIndex[battingTeam];
  const playerId = resolveBatterPlayerId(state, battingTeam, batterSlotIdx);
  const batterName =
    state.playerOverrides[battingTeam]?.[playerId]?.nickname?.trim() ||
    generateRoster(state.teams[battingTeam]).batters.find((p) => p.id === playerId)?.name;
  const playEntry: PlayLogEntry = {
    inning: state.inning,
    half: battingTeam,
    batterNum: batterSlotIdx + 1,
    playerId,
    ...(batterName ? { batterName } : {}),
    team: battingTeam,
    event: type,
    runs,
    rbi,
  };

  const isWalk = type === Hit.Walk;
  const logged: State = {
    ...state,
    playLog: [...state.playLog, playEntry],
    pitcherGameLog: updateActivePitcherLog(
      state.pitcherGameLog ?? [[], []],
      pitchingTeam,
      (entry) => ({
        ...entry,
        hitsAllowed: entry.hitsAllowed + (isWalk ? 0 : 1),
        walksAllowed: entry.walksAllowed + (isWalk ? 1 : 0),
        homersAllowed: entry.homersAllowed + (type === Hit.Homerun ? 1 : 0),
        battersFaced: entry.battersFaced + 1,
      }),
    ),
  };
  return nextBatter(
    incrementBatterPlateAppearances(incrementPitcherFatigue(logged), battingTeam, playerId),
  );
};

/**
 * Process a confirmed hit — the batter has already been determined to reach base.
 * Handles runner advancement, run scoring, play log, and lineup rotation.
 * No pop-out check is applied here; that determination belongs to the caller.
 *
 * `base` must already have pitchKey incremented and count/decision fields cleared.
 */
const processConfirmedHit = (
  type: Hit,
  base: State,
  log: (msg: string) => void,
  strategy: Strategy = "balanced",
): State => {
  const battingTeam = base.atBat as 0 | 1;
  const pitchingTeam = (1 - (base.atBat as number)) as 0 | 1;
  const batterSlotIdx = base.batterIndex[battingTeam];
  const playerId = resolveBatterPlayerId(base, battingTeam, batterSlotIdx);

  // ── Speed-based + strategy-based runner advancement ───────────────────────
  // Apply probabilistic advancement BEFORE calling advanceRunners so that
  // runners who score early are removed from the base layout first.
  const advanceMod = stratMod(strategy, "advance");
  const currentRunnerIds =
    base.baseRunnerIds ?? ([null, null, null] as [string | null, string | null, string | null]);

  const adjustedBase: [number, number, number] = [...base.baseLayout] as [number, number, number];
  const adjustedRunnerIds: [string | null, string | null, string | null] = [
    ...currentRunnerIds,
  ] as [string | null, string | null, string | null];
  let bonusRuns = 0;

  if (type === Hit.Single) {
    // Runner on 2nd: probabilistic scoring chance (~60% base, scaled by strategy + runner speed).
    if (adjustedBase[1]) {
      const runner2ndSpeedMod = getSpeedMod(base, adjustedRunnerIds[1]);
      const scoreChance = Math.max(
        40,
        Math.min(85, Math.round(60 * advanceMod) + Math.round(runner2ndSpeedMod * 1.5)),
      );
      if (getRandomInt(100) < scoreChance) {
        adjustedBase[1] = 0;
        adjustedRunnerIds[1] = null;
        bonusRuns++;
        log("Runner on second scores!");
      }
    }
  } else if (type === Hit.Double) {
    // Runner on 1st: probabilistic scoring chance (~30% base, scaled by strategy + runner speed).
    // (advanceRunners places runner from 1st on 3rd for a double by default.)
    if (adjustedBase[0]) {
      const runner1stSpeedMod = getSpeedMod(base, adjustedRunnerIds[0]);
      const scoreChance = Math.max(
        15,
        Math.min(55, Math.round(30 * advanceMod) + Math.round(runner1stSpeedMod * 1.5)),
      );
      if (getRandomInt(100) < scoreChance) {
        adjustedBase[0] = 0;
        adjustedRunnerIds[0] = null;
        bonusRuns++;
        log("Runner scores from first on the double!");
      }
    }
  }
  // ── End speed-based + strategy pre-processing ─────────────────────────────

  const { newBase, runsScored, newRunnerIds } = advanceRunners(
    type,
    adjustedBase,
    adjustedRunnerIds,
  );
  const totalRuns = runsScored + bonusRuns;
  const newScore: [number, number] = [base.score[0], base.score[1]];
  newScore[base.atBat] += totalRuns;

  if (runsScored > 0) {
    log(runsScored === 1 ? "One run scores!" : `${runsScored} runs score!`);
  }

  // Runner from 1st: sometimes stretches to 3rd on a single (if 3rd is empty after advance).
  const finalBase: [number, number, number] = [...newBase] as [number, number, number];
  const finalRunnerIds: [string | null, string | null, string | null] = [...newRunnerIds] as [
    string | null,
    string | null,
    string | null,
  ];

  if (type === Hit.Single && base.baseLayout[0]) {
    // Original runner was on 1st; they are now on 2nd (newBase[1]).
    // Use post-advance state for the 3rd-base check: if 3rd is now empty the
    // runner can stretch (e.g. a runner who was on 3rd may have scored on the play,
    // opening up the bag — the pre-advance !base.baseLayout[2] guard was too strict).
    if (finalBase[1] && !finalBase[2]) {
      const runner1stSpeedMod = getSpeedMod(base, currentRunnerIds[0]);
      const stretchChance = Math.max(
        10,
        Math.min(45, Math.round(28 * advanceMod) + Math.round(runner1stSpeedMod * 1.5)),
      );
      if (getRandomInt(100) < stretchChance) {
        finalBase[2] = 1;
        finalBase[1] = 0;
        finalRunnerIds[2] = finalRunnerIds[1];
        finalRunnerIds[1] = null;
        log("Runner stretches to third!");
      }
    }
  }

  // Place batter on their destination base.
  const batterBase =
    type === Hit.Single || type === Hit.Walk
      ? 0
      : type === Hit.Double
        ? 1
        : type === Hit.Triple
          ? 2
          : null; // HR: batter scores, no base

  if (batterBase !== null) {
    finalRunnerIds[batterBase] = playerId;
  }

  const unearnedRuns = countUnearnedRuns(base, {
    runs: totalRuns,
    scorerIds: runnersGone(currentRunnerIds, finalRunnerIds),
  });
  const withRuns = addInningRuns(
    {
      ...base,
      baseLayout: finalBase,
      score: newScore,
      hitType: type,
      baseRunnerIds: finalRunnerIds,
      pitcherGameLog: updateActivePitcherLog(
        base.pitcherGameLog ?? [[], []],
        pitchingTeam,
        (entry) => ({
          ...entry,
          runsAllowed: entry.runsAllowed + totalRuns,
          unearnedRuns: (entry.unearnedRuns ?? 0) + unearnedRuns,
        }),
      ),
    },
    totalRuns,
  );
  return completeHit(withRuns, { type, runs: totalRuns, rbi: totalRuns });
};

/** Options for `handleBallInPlay`. */
export interface HandleBallInPlayOptions {
  /** Batter's active strategy. Defaults to `"balanced"`. */
  strategy?: Strategy;
  /** The pitch that was hit. Without it the ball flies as if from an average pitch. */
  pitch?: HitPitch;
}

type Bases = [number, number, number];
type BaseIds = [string | null, string | null, string | null];

/** Display name of any player on either team, when the roster knows one. */
const lookUpName = (state: State, playerId: string): string | undefined =>
  state.playerOverrides?.[0]?.[playerId]?.nickname?.trim() ||
  state.playerOverrides?.[1]?.[playerId]?.nickname?.trim() ||
  undefined;

/**
 * Applies a decided ball in play to the game: moves the runners, scores the runs,
 * and records the hit, the outs or the error. Takes no random numbers.
 *
 * `state` must still have the pitch key from before the pitch.
 */
export const applyPlay = (
  state: State,
  play: PlayResult,
  { contact, log }: { contact: BattedBallType; log: (msg: string) => void },
): State => {
  const battingTeam = state.atBat;
  const pitchingTeam = (1 - battingTeam) as 0 | 1;
  const slotIdx = state.batterIndex[battingTeam];
  const batterId = resolveBatterPlayerId(state, battingTeam, slotIdx);

  for (const line of describePlay(play, (id) => lookUpName(state, id))) log(line);

  const baseLayout: Bases = [0, 0, 0];
  const baseRunnerIds: BaseIds = [null, null, null];
  const scorerIds: string[] = [];
  let runs = 0;
  for (const { id, from, to } of play.moves) {
    if (to === "out") continue;
    if (to === 4) {
      runs++;
      if (id !== null && !play.unearnedFrom.includes(from)) scorerIds.push(id);
    } else {
      baseLayout[to - 1] = 1;
      baseRunnerIds[to - 1] = id;
    }
  }
  if (runs > 0) log(runs === 1 ? "One run scores!" : `${runs} runs score!`);

  // A batter who replaces a runner on a fielder's choice takes over the missed out too.
  const retiredRunnerIds =
    play.outcome === "fielders_choice"
      ? []
      : play.moves.filter((m) => m.to === "out" && m.from !== 0).map((m) => m.id);
  const missedOuts = missedOutsAfter(state, retiredRunnerIds);
  const outsOnPlay = play.outsRecorded + play.outsLost;
  const unearnedRuns = Math.min(
    runs,
    play.unearnedFrom.length +
      countUnearnedRuns({ ...state, missedOuts }, { runs, scorerIds, outsOnPlay }),
  );

  // Runs from here on are unearned if the runner should not have been on base. A batter
  // who reaches while that runner is forced out takes over the status.
  const forcedOutId = play.moves.find((m) => m.to === "out" && m.from !== 0)?.id ?? null;
  let unearnedStatus = unearnedStatusOf(state);
  if (play.outcome === "reached_on_error") {
    unearnedStatus = {
      unearnedRunnerIds: [...unearnedStatus.unearnedRunnerIds, batterId],
      missedOutRunnerIds: [...unearnedStatus.missedOutRunnerIds, batterId],
    };
  }
  if (play.outcome === "fielders_choice") {
    unearnedStatus = passUnearnedStatus(state, { forcedOutId, batterId });
  }

  const score: [number, number] = [...state.score];
  score[battingTeam] += runs;
  const moved = addInningRuns(
    {
      ...state,
      balls: 0,
      strikes: 0,
      pendingDecision: null,
      onePitchModifier: null,
      pinchHitterStrategy: null,
      pitchKey: (state.pitchKey ?? 0) + 1,
      hitType: play.hit ?? undefined,
      baseLayout,
      baseRunnerIds,
      score,
      lastBattedBall: toBattedBallRecord(play, { contact, pitchKey: state.pitchKey ?? 0 }),
      ...unearnedStatus,
      missedOuts: missedOuts + play.outsLost,
      errorLog: play.error
        ? [
            ...(state.errorLog ?? []),
            {
              inning: state.inning,
              team: pitchingTeam,
              playerId: play.error.playerId,
              position: play.error.position,
              kind: play.error.kind,
            },
          ]
        : (state.errorLog ?? []),
      pitcherGameLog: updateActivePitcherLog(
        state.pitcherGameLog ?? [[], []],
        pitchingTeam,
        (entry) => ({
          ...entry,
          runsAllowed: entry.runsAllowed + runs,
          unearnedRuns: (entry.unearnedRuns ?? 0) + unearnedRuns,
        }),
      ),
    },
    runs,
  );

  if (play.hit !== null) {
    return completeHit(moved, { type: play.hit, runs, rbi: play.rbi });
  }
  const credit = { rbi: play.rbi, isSacFly: play.isSacFly };
  if (play.outsRecorded === 0) return reachOnError(moved, credit);

  let next = moved;
  for (let out = 1; out < play.outsRecorded; out++) next = playerOut(next, log);
  return playerOut(next, log, true, credit);
};

/**
 * Resolves a ball in play from its contact type.
 *
 * Takes exactly one number from the game's random sequence. The ball-in-play model
 * turns it into where the ball goes, who fields it and who is safe, and `applyPlay`
 * writes that into the game.
 */
export const handleBallInPlay = (
  battedBallType: BattedBallType,
  state: State,
  log: (msg: string) => void,
  { strategy = "balanced", pitch }: HandleBallInPlayOptions = {},
): State => {
  const playSeed = Math.floor(random() * 4294967296);
  const play = resolveBallInPlay(
    buildPlayInput(state, { contact: battedBallType, strategy, pitch, playSeed }),
  );
  return applyPlay(state, play, { contact: battedBallType, log });
};

/**
 * Process a direct-outcome hit (walks, bunt singles, intentional walks).
 *
 * Still applies a pop-out filter for non-HR, non-Walk types so that bunt
 * singles can be popped up (realistic: a bunt that pops up is an out).
 * For the contact-path from usePitchDispatch, use `handleBallInPlay` instead.
 */
export const hitBall = (
  type: Hit,
  state: State,
  log: (msg: string) => void,
  strategy: Strategy = "balanced",
): State => {
  const pitchKey = (state.pitchKey ?? 0) + 1;
  const base = {
    ...state,
    balls: 0,
    strikes: 0,
    pendingDecision: null as DecisionType | null,
    onePitchModifier: null as OnePitchModifier,
    pinchHitterStrategy: null as Strategy | null,
    pitchKey,
  };
  const randomNumber = getRandomInt(1000);

  // Batter overrides
  const battingTeam = state.atBat as 0 | 1;
  const batterSlotIdx = state.batterIndex[battingTeam];
  const playerId = resolveBatterPlayerId(state, battingTeam, batterSlotIdx);
  const batterMods = playerId
    ? (state.resolvedMods?.[battingTeam]?.[playerId] ?? ZERO_MODS)
    : ZERO_MODS;

  // Pitcher overrides
  const pitchingTeam = (1 - (state.atBat as number)) as 0 | 1;
  const activePitcherId =
    state.rosterPitchers[pitchingTeam]?.[state.activePitcherIdx[pitchingTeam]];
  const pitcherMods = activePitcherId
    ? (state.resolvedMods?.[pitchingTeam]?.[activePitcherId] ?? ZERO_MODS)
    : ZERO_MODS;

  // Pitcher fatigue: more pitches thrown → higher factor → easier to get hits.
  const pitcherBattersFaced = (state.pitcherBattersFaced ?? [0, 0])[pitchingTeam];
  const pitcherPitchCount = (state.pitcherPitchCount ?? [0, 0])[pitchingTeam];
  const fatigueFactor = computeFatigueFactor(
    pitcherPitchCount,
    pitcherBattersFaced,
    pitcherMods.staminaMod,
  );

  // contactMod: higher contact = higher threshold (easier to get hits)
  // movementMod: higher movement = lower threshold (harder to hit clean)
  // velocityMod: higher velocity = slightly lower threshold (harder to make solid contact)
  // fatigueFactor > 1: tired pitcher → higher threshold → easier to hit (more balls in play)
  const contactFactor = 1 + batterMods.contactMod / 100;
  const pitchingFactor = 1 - (pitcherMods.movementMod + pitcherMods.velocityMod / 2) / 100;
  const popOutThreshold = Math.round(
    750 *
      stratMod(strategy, "contact") *
      contactFactor *
      Math.max(0.5, pitchingFactor) *
      fatigueFactor,
  );

  if (randomNumber >= popOutThreshold && type !== Hit.Homerun && type !== Hit.Walk) {
    if (getRandomInt(100) < 40) {
      // ~40% of non-HR outs are ground balls; rest are fly balls / pop-ups.
      return handleGrounder(state, log, pitchKey);
    } else {
      log("Popped it up — that's an out.");
      // batterCompleted=true: the batter's at-bat ended with a pop-out.
      return playerOut({ ...state, pitchKey, hitType: undefined }, log, true);
    }
  }

  if (HIT_CALLOUTS[type]) log(HIT_CALLOUTS[type]);
  return processConfirmedHit(type, base, log, strategy);
};
