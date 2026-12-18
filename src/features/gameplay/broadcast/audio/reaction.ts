import { playTransition } from "../model/play";
import type { PlayKind } from "../model/types";
import type { BroadcastCue } from "./types";

interface AudienceEvent {
  kind: PlayKind;
  before: { atBat: 0 | 1; score: readonly number[] };
  after: { score: readonly number[] };
}

type Situation = Parameters<typeof playTransition>[0];

/** Give the home side a shorter roar when they tie or take a late lead.
 * A visitor rally and an insurance run keep their normal reactions. */
export function homeCelebration(before: Situation, after: Situation) {
  if (playTransition(before, after).walkOff) return "walk-off";
  if (
    before.inning >= 7 &&
    before.atBat === 1 &&
    !after.gameOver &&
    before.score[1] <= before.score[0] &&
    after.score[1] > before.score[1] &&
    after.score[1] >= after.score[0]
  )
    return "rally";
}

/** Both views share a home crowd. Only committed, typed outcomes inform its reaction. */
export function crowdReaction({ kind, before, after }: AudienceEvent): BroadcastCue | undefined {
  const homeBatting = before.atBat === 1;
  const scored = after.score[before.atBat] > before.score[before.atBat];
  if (kind === "home-run" || scored) return homeBatting ? "cheer" : "groan";
  switch (kind) {
    case "single":
    case "double":
    case "triple":
    case "steal":
      return homeBatting ? "applause" : "gasp";
    case "flyout":
    case "groundout":
    case "double-play":
    case "fielder-choice":
    case "strikeout":
    case "caught-stealing":
      return homeBatting ? "groan" : "applause";
  }
}

/** Only pre-pitch facts can change the sound before contact. No outcome leaks. */
export function prePitchCue(before: {
  pitchKey: number;
  balls: number;
  strikes: number;
  score: readonly number[];
}): BroadcastCue | undefined {
  if (before.pitchKey === 0) return "park";
  if (
    before.balls === 3 &&
    before.strikes === 2 &&
    Math.abs(before.score[0] - before.score[1]) <= 2
  )
    return "anticipation";
  if (before.pitchKey % 31 === 7) return "dugout";
}

export function umpireCue(kind: PlayKind, swung?: boolean): BroadcastCue | undefined {
  if (kind === "called-strike" || (kind === "strikeout" && swung === false)) return "strike";
  if (kind === "steal") return "safe";
  if (kind === "groundout" || kind === "caught-stealing") return "out";
}
