import type { PitchType } from "@feat/gameplay/constants/pitchTypes";

import { fnv1a } from "@storage/hash";

import type { CallLook, ChallengeDecision, PitchCall } from "./decisionTypes";
import { checkWalkoff } from "./gameOver";
import type { State } from "./gameStateTypes";
import { applyPitchCall } from "./playerActions";
import { withStrikeoutLog } from "./reducerHelpers";

/** Challenges each team starts the game with. A successful challenge is kept. */
export const CHALLENGES_PER_TEAM = 2;

/**
 * Called pitches in 1000 that an average plate umpire gets wrong (MLB in 2025: 7.2%).
 * Used until a game brings its own umpire in `State.umpireMissRate`.
 */
export const AVERAGE_UMPIRE_MISS_RATE = 72;

/** Called strikes are wrong about four times as often as called balls (12% against 3%). */
const MISS_WEIGHT: Record<PitchCall, number> = { strike: 1.6, ball: 0.4 };

/** Calls in 1000 that look "wrong" or "close" from the dugout. The rest look "clear". */
interface LookRates {
  wrong: number;
  close: number;
}

/**
 * How calls look, by what was called and whether the umpire missed it. The fielding side
 * spots a bad ball call far more often than the batter spots a bad strike: the catcher has
 * the better view. Tuned so two AI teams land near MLB's 2026 season, with about 4
 * challenges a game, a little over half of them won, and more won by the fielding side.
 */
const LOOK_RATES: Record<PitchCall, { missed: LookRates; correct: LookRates }> = {
  strike: { missed: { wrong: 90, close: 250 }, correct: { wrong: 7, close: 30 } },
  ball: { missed: { wrong: 550, close: 300 }, correct: { wrong: 10, close: 24 } },
};

/** From this inning on, the AI also spends challenges on calls that only look close. */
const AI_LATE_INNING = 8;

/** Who may challenge calls in this game. Absent from an action = challenges are off. */
export interface ChallengeRules {
  /** Team whose challenges are put to the human manager; null = the AI runs both teams. */
  humanTeam: 0 | 1 | null;
}

/**
 * A number from 0 to 999 derived from the call's own roll. It never draws from the
 * game's PRNG, so a game in which nobody wins a challenge plays out exactly as it
 * would with challenges off.
 */
const deriveRoll = (state: State, callRoll: number, salt: string): number =>
  parseInt(
    fnv1a(`${salt}:${callRoll}:${state.pitchKey}:${state.inning}:${state.balls}:${state.strikes}`),
    16,
  ) % 1000;

/** The team a call goes against — the only one with a reason to challenge it. */
export const challengingTeam = (state: State, call: PitchCall): 0 | 1 =>
  call === "strike" ? state.atBat : ((1 - state.atBat) as 0 | 1);

const judgeCall = (
  state: State,
  { call, callRoll, missRate }: { call: PitchCall; callRoll: number; missRate: number },
): { missed: boolean; look: CallLook } => {
  const missed = deriveRoll(state, callRoll, "missed") < missRate * MISS_WEIGHT[call];
  const lookRoll = deriveRoll(state, callRoll, "look");
  const rates = LOOK_RATES[call][missed ? "missed" : "correct"];
  if (lookRoll < rates.wrong) return { missed, look: "wrong" };
  return { missed, look: lookRoll < rates.wrong + rates.close ? "close" : "clear" };
};

/** The AI never sees whether the call was missed, only how it looked. */
const aiChallenges = (state: State, call: PitchCall, look: CallLook): boolean => {
  if (look === "wrong") return true;
  const endsAtBat = call === "strike" ? state.strikes === 2 : state.balls === 3;
  return look === "close" && (endsAtBat || state.inning >= AI_LATE_INNING);
};

/** Applies a call and everything that follows from it, up to a walk-off. */
const applyCall = (
  state: State,
  log: (msg: string) => void,
  call: PitchCall,
  pitchType?: PitchType,
): State => {
  const result = applyPitchCall(state, log, call, pitchType);
  // checkWalkoff is required here: a 4th ball (walk) can score the game-winning run
  // in the bottom of the 9th or later (e.g. bases-loaded walk in extra innings).
  return checkWalkoff(withStrikeoutLog(state, result), log);
};

const reviewCall = (
  state: State,
  log: (msg: string) => void,
  {
    call,
    missed,
    pitchType,
    teamIdx,
  }: Pick<ChallengeDecision, "call" | "missed" | "pitchType" | "teamIdx">,
): State => {
  log(`${state.teamLabels[teamIdx]} challenge the ${call} call.`);
  if (missed) {
    const corrected: PitchCall = call === "ball" ? "strike" : "ball";
    log(`Call overturned! It was a ${corrected}.`);
    return applyCall(state, log, corrected, pitchType);
  }
  const remaining: [number, number] = [...state.challengesRemaining];
  remaining[teamIdx] -= 1;
  log(`The call stands. ${remaining[teamIdx]} left.`);
  return applyCall({ ...state, challengesRemaining: remaining }, log, call, pitchType);
};

/**
 * Applies a called pitch, giving the team it went against the chance to challenge.
 * For the human's team, a call worth challenging is held back as a pending decision:
 * nothing about it is applied until `settleChallenge`, so there is nothing to undo.
 */
export const resolveCalledPitch = (
  state: State,
  log: (msg: string) => void,
  { call, callRoll, pitchType }: { call: PitchCall; callRoll: number; pitchType?: PitchType },
  rules?: ChallengeRules,
): State => {
  if (!rules) return applyCall(state, log, call, pitchType);

  const teamIdx = challengingTeam(state, call);
  const missRate = state.umpireMissRate ?? AVERAGE_UMPIRE_MISS_RATE;
  const { missed, look } = judgeCall(state, { call, callRoll, missRate });
  if (look === "clear" || state.challengesRemaining[teamIdx] < 1) {
    return applyCall(state, log, call, pitchType);
  }

  if (rules.humanTeam === teamIdx) {
    log(
      `Called ${call}${look === "wrong" ? ", and that looked like a miss" : " on a close pitch"}.`,
    );
    return {
      ...state,
      pendingDecision: {
        kind: "challenge",
        call,
        callNumber: (call === "strike" ? state.strikes : state.balls) + 1,
        look,
        missed,
        pitchType,
        teamIdx,
        challengesLeft: state.challengesRemaining[teamIdx],
      },
    };
  }
  return aiChallenges(state, call, look)
    ? reviewCall(state, log, { call, missed, pitchType, teamIdx })
    : applyCall(state, log, call, pitchType);
};

/** Finishes a held call: reviewed when the manager challenges it, applied as called if not. */
export const settleChallenge = (
  state: State,
  log: (msg: string) => void,
  decision: ChallengeDecision,
  challenged: boolean,
): State => {
  const live: State = { ...state, pendingDecision: null };
  return challenged
    ? reviewCall(live, log, decision)
    : applyCall(live, log, decision.call, decision.pitchType);
};
