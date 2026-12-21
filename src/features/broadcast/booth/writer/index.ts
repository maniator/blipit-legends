import type {
  BoothLine,
  BoothRequest,
  CommentaryStyle,
  CommentaryWriter,
} from "@feat/broadcast/booth/types";
import type { State } from "@feat/gameplay/context/index";

import * as after from "./after";
import type { Booth, PitchSpot } from "./context";
import { PRIORITY } from "./context";
import { createDeck } from "./deck";
import { createMemory } from "./memory";
import * as plays from "./plays";
import * as setup from "./setup";
import { estimateSeconds } from "./words";
import { final } from "./wrapup";

/** A request may also say where the pitch crossed, once the presentation decides that. */
export type WriterRequest = BoothRequest & { pitchSpot?: PitchSpot };

/** Keep the most important lines that fit, in the order they were written. */
export const fitToTime = (lines: BoothLine[], available: number): BoothLine[] => {
  const ranked = lines
    .map((line, order) => ({ line, order, seconds: estimateSeconds(line.text) }))
    .sort((a, b) => b.line.priority - a.line.priority || a.order - b.order);
  let left = available;
  const kept = ranked.filter(({ line, seconds }, rank) => {
    const mustSay = rank === 0 && line.priority >= PRIORITY.call;
    if (seconds > left && !mustSay) return false;
    left -= seconds;
    return true;
  });
  const orders = new Set(kept.map(({ order }) => order));
  // Lines are visited in order, so losing an opening remark loses the whole exchange after it.
  return lines.filter((line, order) => {
    if (orders.has(order) && line.reply && !orders.has(order - 1)) orders.delete(order);
    return orders.has(order);
  });
};

const compose = (booth: Booth, request: WriterRequest): BoothLine[] => {
  const { beat, event, presented } = request;
  switch (beat) {
    case "welcome":
      return setup.welcome(booth, presented);
    case "matchup":
      return setup.matchup(booth, presented);
    case "between_pitches":
      return setup.betweenPitches(booth, presented);
    case "windup":
      return setup.windup(booth, presented);
    case "contact":
      if (event.kind === "steal") return plays.runnerGoes(booth);
      if (event.kind !== "pitch" || !event.contact) return [];
      return plays.contact(booth, presented, event.contact, request.ball);
    case "result":
      if (event.kind === "steal") return plays.stealResult(booth, event);
      if (event.kind !== "pitch") return [];
      return plays.pitchResult(booth, event, request.ball, request.pitchSpot);
    case "aftermath":
      return after.aftermath(booth, event, request.significance);
    case "substitution":
      if (event.kind !== "pitching_change" && event.kind !== "pinch_hitter") return [];
      return after.substitution(booth, event);
    case "decision":
      return after.decision(booth, event, presented);
    case "half_break":
      return after.halfBreak(booth, presented);
    case "stretch":
      return after.stretch(booth);
    case "final":
      return final(booth, presented);
  }
};

/** Beats that follow the reveal. A pending decision or a windup still has a secret to keep. */
const isPublic = ({ beat, event }: WriterRequest): boolean =>
  beat === "result" ||
  beat === "aftermath" ||
  beat === "substitution" ||
  event.kind === "defensive_shift" ||
  event.kind === "session";

const seedOf = (state: State | null): string =>
  state ? (state.gameInstanceId ?? state.teamLabels.join("|")) : "booth";

export const createCommentaryWriter = (): CommentaryWriter => {
  const fresh = (state: State | null): Booth => ({
    deck: createDeck(seedOf(state)),
    memory: createMemory(),
    style: "television" as CommentaryStyle,
    available: 0,
    sinceReset: 0,
    remarks: 0,
    lastRemark: new Map(),
  });
  let booth = fresh(null);

  return {
    reset(state) {
      booth = fresh(state);
    },
    write(request) {
      booth.style = request.style;
      booth.available = request.available;
      const lines = compose(booth, request);
      if (isPublic(request)) booth.memory.watched(request.event);
      return fitToTime(lines, request.available);
    },
  };
};
