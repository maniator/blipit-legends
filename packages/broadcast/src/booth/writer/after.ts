import type { BoothLine, BoothRequest } from "@feat/broadcast/booth/types";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import { isTagUp } from "./advances";
import type { Moment } from "./banter/parse";
import * as closePitch from "./closePitch";
import type { Booth } from "./context";
import { color, PRIORITY } from "./context";
import { managerStory } from "./dugout";
import { spokenPlayer } from "./names";
import { TAG_UP_REACTION } from "./phrases/advances";
import { GREAT_PLAY_REACTION } from "./phrases/greatPlays";
import * as REACT from "./phrases/reactions";
import { reactionTokens, settledState } from "./plays";
import { once, react } from "./react";
import type { Tokens } from "./tokens";
import { viewTokens } from "./tokens";
import { buildView, largestDeficit } from "./view";
import { spell } from "./words";

/** How likely Jim is to have something to say about a play, 0–1. */
const appetite = (booth: Booth, event: PitchEvent, significance: number): number => {
  if (!event.result) return 0;
  const base = booth.style === "radio" ? 0.42 : 0.22;
  const special: Partial<Record<NonNullable<PitchEvent["result"]>, number>> = {
    homerun: 1,
    triple: 0.9,
    double_play: 0.75,
    double: 0.6,
    strikeout: 0.4,
    line_out: 0.5,
    sacrifice_fly: 0.6,
    sacrifice_bunt: 0.6,
  };
  return Math.max(base, special[event.result] ?? 0, significance);
};

const TALKED_ABOUT: Partial<Record<NonNullable<PitchEvent["result"]>, Moment>> = {
  homerun: "after_homerun",
  triple: "after_triple",
  double: "after_double",
  single: "after_single",
  walk: "after_walk",
  strikeout: "after_strikeout",
  double_play: "after_double_play",
  line_out: "after_line_out",
  fly_out: "after_fly_out",
  ground_out: "after_ground_out",
};

const steal = (booth: Booth, event: StealEvent): BoothLine[] => {
  const home =
    !event.success &&
    event.moves.some(
      (move) => move.to === "out" && (move.outAt === 3 || (move.from === 2 && move.outAt == null)),
    );
  if (!home && !event.endsHalf && booth.deck.roll("steal") > 0.6) return [];
  const talk = react(booth, event.success ? "after_steal" : "after_caught_stealing");
  if (talk.length) return talk;
  const bank = event.success
    ? REACT.STEAL_REACTION.safe
    : home
      ? REACT.STEAL_REACTION.home
      : REACT.STEAL_REACTION.out;
  const text = booth.deck.draw(bank, viewTokens(buildView(settledState(event))), {
    maxSeconds: booth.available,
    strict: true,
    by: "color",
  });
  return color(text, "engaged", PRIORITY.insight);
};

export const aftermath = (booth: Booth, request: BoothRequest): BoothLine[] => {
  const { event, significance } = request;
  const great = request.ball?.great;
  // The replay follows, and they will have plenty to say about it then.
  if (request.close && request.shownAgain && closePitch.canDiscuss(booth)) return [];
  if (event.kind === "steal") return steal(booth, event);
  if (event.kind !== "pitch" || !event.result || event.endsGame) return [];
  const { deck } = booth;
  const story = managerStory(booth);
  if (story.length) return story;
  const talker = closePitch.wantsRemark(booth, request);
  if (talker) {
    const said = closePitch.remark(booth, talker, request, booth.available);
    if (said.length) return said;
  }
  if (deck.roll("aftermath") > appetite(booth, event, significance)) return [];

  const { battingTeam: team, before, after } = event;
  const other = (1 - team) as 0 | 1;
  const tokens = reactionTokens(booth, event);
  const fit = { maxSeconds: booth.available, strict: true, by: "color" as const };
  const energy = significance > 0.7 ? "excited" : "engaged";
  const say = (bank: readonly string[] | undefined, extra: Tokens = {}) =>
    bank
      ? color(once(booth, deck.draw(bank, { ...tokens, ...extra }, fit)), energy, PRIORITY.insight)
      : [];

  // The catch is what everybody saw. A double play has plenty of talk of its own.
  if (great && event.runs === 0 && (great !== "turn" || deck.roll("turn") < 0.3)) {
    const lines = say(GREAT_PLAY_REACTION[great]);
    if (lines.length) return lines;
  }

  if (event.runs === 0 && isTagUp(event) && deck.roll("tagged") < 0.5) {
    const lines = say(TAG_UP_REACTION);
    if (lines.length) return lines;
  }

  const caughtUp =
    before.score[team] < before.score[other] && after.score[team] >= after.score[other];
  const deficit = largestDeficit(before, team);
  if (caughtUp && deficit >= 3 && !deck.hasTold(`comeback:${team}`)) {
    const lines = say(REACT.COMEBACK_REACTION, { deficit: spell(deficit) });
    if (lines.length) {
      deck.tell(`comeback:${team}`);
      return lines;
    }
  }
  const close = Math.abs(after.score[0] - after.score[1]) <= 2;
  if (event.runs > 0 && before.inning >= 7 && (caughtUp || before.score[0] === before.score[1])) {
    return say(REACT.LEAD_CHANGE_REACTION);
  }
  const threat = before.baseLayout[1] || before.baseLayout[2];
  if (event.endsHalf && event.runs === 0 && threat && close) return say(REACT.STRANDED_REACTION);
  if (event.outcome === "intentional_walk") return [];
  if (event.recorded?.call === "hitBatter") return say(REACT.HIT_BY_PITCH_REACTION);
  const moment = TALKED_ABOUT[event.result];
  const batter = spokenPlayer(before, team, event.batterId);
  const talk = moment
    ? react(booth, moment, { batter: batter.named ? batter.short : undefined })
    : [];
  return talk.length ? talk : say(REACT.REACTION[event.result]);
};
