import { couldEndGame } from "@feat/broadcast/director/moment";
import type { PlayEvent, State } from "@feat/gameplay/context/index";

import type { BroadcastGraphic } from "./graphic";

const BASES = ["first", "second", "third"] as const;

const runners = ({ baseLayout }: State): string => {
  const on = BASES.filter((_, base) => baseLayout[base]);
  if (on.length === 0) return "bases empty";
  if (on.length === 3) return "bases loaded";
  return on.length === 1 ? `runner on ${on[0]}` : `runners on ${on.join(" and ")}`;
};

const standing = ({ atBat, score }: State): string => {
  const margin = score[atBat] - score[1 - atBat];
  if (margin === 0) return "Tie game";
  return margin > 0 ? `Up by ${margin}` : `Down by ${-margin}`;
};

/**
 * Why skipping ahead stopped here: the situation, and nothing about what comes of it. The
 * scorebug above already has the inning and the outs.
 */
export const momentGraphic = ({ seq, after }: PlayEvent): BroadcastGraphic => ({
  id: `${seq}-moment`,
  kind: "moment",
  team: after.atBat,
  title: couldEndGame(after) ? "This could end it" : "Big moment",
  detail: `${standing(after)}, ${runners(after)}`,
  people: [],
  hold: 5,
  weight: 2,
});
