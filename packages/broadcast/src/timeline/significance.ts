import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { battedBallOf, isSubstitution } from "@feat/gameplay/context/playEvents";

import { isTagUp, isThrownOutTagging } from "./tagUps";

const BY_RESULT: Record<string, number> = {
  homerun: 0.72,
  triple: 0.6,
  double: 0.42,
  double_play: 0.5,
  strikeout: 0.32,
  sacrifice_fly: 0.35,
  single: 0.25,
  reached_on_error: 0.35,
  walk: 0.15,
};

/** How big a moment this is: 0 routine … 1 unforgettable. */
export const significanceOf = (event: PlayEvent): number => {
  if (event.kind !== "pitch" && event.kind !== "steal") return isSubstitution(event) ? 0.2 : 0;
  if (event.endsGame) return 1;
  const { before, after, battingTeam: team } = event;
  const margin = Math.abs(before.score[0] - before.score[1]);
  const late = before.inning >= 7 && margin <= 3 ? 0.18 : 0;
  if (event.kind === "steal") return Math.min(1, 0.45 + late);
  if (!event.result) return before.strikes === 2 && before.balls === 3 ? 0.12 : 0;
  const lead = (score: readonly number[]): number => score[team] - score[1 - team];
  const swing = lead(before.score) <= 0 && lead(after.score) > 0 ? 0.2 : 0;
  const threat = event.endsHalf && before.baseLayout.filter(Boolean).length >= 2 ? 0.12 : 0;
  const ball = battedBallOf(event);
  const robbed =
    event.outs > 0 && ball?.caught && (ball.effort === "dive" || ball.effort === "leap");
  const race = isThrownOutTagging(event) ? 0.5 : isTagUp(event) ? 0.3 : 0;
  const base = Math.max(BY_RESULT[event.result] ?? 0.1, robbed ? 0.5 : 0, race);
  return Math.min(1, base + Math.min(0.24, event.runs * 0.07) + swing + late + threat);
};
