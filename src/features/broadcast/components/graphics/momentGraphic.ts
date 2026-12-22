import { couldEndGame } from "@feat/broadcast/director/moment";
import type { PlayEvent, State } from "@feat/gameplay/context/index";

import { ordinal } from "../gameFacts";
import type { BroadcastGraphic } from "./graphic";

const BASES = ["first", "second", "third"] as const;

const runners = ({ baseLayout }: State): string => {
  const on = BASES.filter((_, base) => baseLayout[base]);
  if (on.length === 0) return "bases empty";
  if (on.length === 3) return "bases loaded";
  return on.length === 1 ? `runner on ${on[0]}` : `runners on ${on.join(" and ")}`;
};

const standing = ({ atBat, score, teamLabels }: State): string => {
  const margin = score[atBat] - score[1 - atBat];
  if (margin === 0) return "Tie game";
  return `${teamLabels[atBat]} ${margin > 0 ? "lead" : "trail"} by ${Math.abs(margin)}`;
};

/** Why skipping ahead stopped here: the situation, and nothing about what comes of it. */
export const momentGraphic = ({ seq, after }: PlayEvent): BroadcastGraphic => {
  const { atBat, inning, outs } = after;
  const half = `${atBat === 0 ? "Top" : "Bottom"} of the ${ordinal(inning)}`;
  const out = outs === 0 ? "no outs" : `${outs} ${outs === 1 ? "out" : "outs"}`;
  return {
    id: `${seq}-moment`,
    kind: "moment",
    team: atBat,
    title: couldEndGame(after) ? "This could end it" : "Big moment",
    detail: `${half}, ${out}, ${runners(after)}. ${standing(after)}.`,
    people: [],
    hold: 5,
    weight: 2,
  };
};
