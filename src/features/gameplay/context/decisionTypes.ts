import type { PitchType } from "@feat/gameplay/constants/pitchTypes";

import type { PinchHitterCandidate } from "./playerTypes";

/** An umpire's call on a pitch the batter didn't swing at. */
export type PitchCall = "ball" | "strike";

/** How a called pitch looked from the dugout. Only a hint: the look can be deceiving. */
export type CallLook = "clear" | "close" | "wrong";

/** A called pitch held back while the manager decides whether to challenge it. */
export interface ChallengeDecision {
  kind: "challenge";
  call: PitchCall;
  /** Which ball or strike of the count this would be, e.g. 3 for strike three. */
  callNumber: number;
  look: CallLook;
  /** Whether the umpire got it wrong. Never show this before the challenge is made. */
  missed: boolean;
  pitchType?: PitchType;
  /** The team the call went against. */
  teamIdx: 0 | 1;
  /** How many challenges that team has left. */
  challengesLeft: number;
}

export type DecisionType =
  | ChallengeDecision
  | { kind: "steal"; base: 0 | 1; successPct: number }
  | { kind: "bunt" }
  | { kind: "count30" }
  | { kind: "count02" }
  | { kind: "ibb" }
  | { kind: "ibb_or_steal"; base: 0 | 1; successPct: number }
  | {
      kind: "pinch_hitter";
      /** Available bench players for selection (empty when no bench roster is set). */
      candidates: PinchHitterCandidate[];
      /** Team index that is batting (the team making the substitution). */
      teamIdx: 0 | 1;
      /** Lineup position index of the current batter being replaced. */
      lineupIdx: number;
      /** Throwing side of the active pitcher the pinch hitter would face. */
      pitcherHandedness?: "R" | "L";
      /** Current batter platoon edge (positive = batter edge). */
      currentBatterMatchupDeltaPct?: number;
      /** Completed plate appearances for the current batter this game. */
      currentBatterPlateAppearances?: number;
      /** Current batter fatigue penalties for manager decision context. */
      currentBatterFatigueContactPenalty?: number;
      currentBatterFatiguePowerPenalty?: number;
    }
  | { kind: "defensive_shift" };

export type OnePitchModifier = "take" | "swing" | "protect" | "normal" | null;
