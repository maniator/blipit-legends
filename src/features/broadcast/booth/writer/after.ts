import type { BoothLine } from "@feat/broadcast/booth/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import type {
  PitchEvent,
  ShiftEvent,
  StealEvent,
  SubstitutionEvent,
} from "@feat/gameplay/context/playEvents";

import type { Moment } from "./banter/parse";
import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import { spokenPlayer, spokenTeam } from "./names";
import * as BREAK from "./phrases/breaks";
import { MANAGER_STORY } from "./phrases/managerMoves";
import * as REACT from "./phrases/reactions";
import { reactionTokens, settledState } from "./plays";
import type { Tokens } from "./tokens";
import { teamTokens, viewTokens } from "./tokens";
import { buildView, largestDeficit } from "./view";
import { plural, secondsFor, spell } from "./words";

/** How likely Josie is to have something to say about a play, 0–1. */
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

/** Share of remarks that become a conversation when the two of them have one to offer. */
const TALK_IT_OVER = 0.55;

const react = (booth: Booth, when: Moment, tokens: Tokens = {}, spent = 0): BoothLine[] =>
  booth.deck.roll("react") < TALK_IT_OVER
    ? booth.banter.choose({
        slot: "pitch",
        moments: [when],
        seconds: booth.available - spent,
        priority: PRIORITY.insight,
        tokens,
      })
    : [];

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
  if (booth.deck.roll("steal") > 0.6) return [];
  const talk = react(booth, event.success ? "after_steal" : "after_caught_stealing");
  if (talk.length) return talk;
  const bank = event.success ? REACT.STEAL_REACTION.safe : REACT.STEAL_REACTION.out;
  const text = booth.deck.draw(bank, viewTokens(buildView(settledState(event))), {
    maxSeconds: booth.available,
    strict: true,
  });
  return color(text, "engaged", PRIORITY.insight);
};

/** General remarks wear out fast: one airing per game. */
const once = (booth: Booth, text: string | null): string | null => {
  if (!text || booth.deck.hasTold(text)) return null;
  booth.deck.tell(text);
  return text;
};

/** A decision that has now had its consequence. Each pair is told once a game. */
const managerStory = (booth: Booth, event: PlayEvent): BoothLine[] => {
  const story = booth.memory.storyOf(event);
  if (!story) return [];
  const pairs = MANAGER_STORY[story].filter(([fact]) => !booth.deck.hasTold(fact));
  const fact = booth.deck.draw(
    pairs.map(([said]) => said),
    {},
    { maxSeconds: booth.available, strict: true },
  );
  const pair = pairs.find(([said]) => said === fact);
  if (!fact || !pair) return [];
  booth.deck.tell(fact);
  const answer = booth.deck.draw([pair[1]], {});
  return [
    ...pbp(fact, "engaged", PRIORITY.insight),
    ...reply(color(answer, "engaged", PRIORITY.insight)),
  ];
};

export const aftermath = (booth: Booth, event: PlayEvent, significance: number): BoothLine[] => {
  if (event.kind === "steal") return steal(booth, event);
  if (event.kind !== "pitch" || !event.result || event.endsGame) return [];
  const { deck } = booth;
  const story = managerStory(booth, event);
  if (story.length) return story;
  if (deck.roll("aftermath") > appetite(booth, event, significance)) return [];

  const { battingTeam: team, before, after } = event;
  const other = (1 - team) as 0 | 1;
  const tokens = reactionTokens(booth, event);
  const fit = { maxSeconds: booth.available, strict: true };
  const energy = significance > 0.7 ? "excited" : "engaged";
  const say = (bank: readonly string[] | undefined, extra: Tokens = {}) =>
    bank
      ? color(once(booth, deck.draw(bank, { ...tokens, ...extra }, fit)), energy, PRIORITY.insight)
      : [];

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
  const moment = TALKED_ABOUT[event.result];
  const batter = spokenPlayer(before, team, event.batterId);
  const talk = moment
    ? react(booth, moment, { batter: batter.named ? batter.short : undefined })
    : [];
  return talk.length ? talk : say(REACT.REACTION[event.result]);
};

export const substitution = (booth: Booth, event: SubstitutionEvent): BoothLine[] => {
  const { deck } = booth;
  const { team, inId, outId, before } = event;
  const ks = before.pitcherGameLog[team]?.find((entry) => entry.pitcherId === outId);
  const incoming = spokenPlayer(event.after, team, inId);
  const pitching = event.kind === "pitching_change";
  const tokens: Tokens = {
    ...viewTokens(buildView(event.after)),
    ...teamTokens("team", spokenTeam(before.teamLabels[team])),
    inFull: incoming.named ? incoming.full : pitching ? "a new pitcher" : "a new hitter",
    out: spokenPlayer(before, team, outId).short,
    thrown: ks && ks.pitchesThrown > 1 ? spell(ks.pitchesThrown) : undefined,
    ks: ks && ks.strikeoutsRecorded > 0 ? plural(ks.strikeoutsRecorded, "strikeout") : undefined,
  };
  const news = pitching ? BREAK.PITCHING_CHANGE : BREAK.PINCH_HITTER;
  const view = pitching ? BREAK.PITCHING_CHANGE_COLOR : BREAK.PINCH_HITTER_COLOR;
  const call = pbp(deck.draw(news, tokens), "engaged", PRIORITY.call);
  const talk = react(
    booth,
    pitching ? "after_pitching_change" : "after_pinch_hitter",
    {},
    secondsFor(call),
  );
  if (talk.length) return [...call, ...talk];
  return [
    ...call,
    ...(pitching ? pbp(deck.draw(BREAK.PITCHER_EXIT, tokens), "calm", PRIORITY.setup) : []),
    ...reply(color(once(booth, deck.draw(view, tokens)), "calm", PRIORITY.insight)),
  ];
};

const shift = (booth: Booth, event: ShiftEvent): BoothLine[] => {
  const tokens = viewTokens(buildView(event.after));
  const bank = event.on ? BREAK.SHIFT_ON : BREAK.SHIFT_OFF;
  const news = pbp(booth.deck.draw(bank, tokens), "calm", PRIORITY.setup);
  const talk = event.on ? react(booth, "after_shift", {}, secondsFor(news)) : [];
  if (talk.length) return [...news, ...talk];
  return [
    ...news,
    ...(event.on
      ? reply(
          color(once(booth, booth.deck.draw(BREAK.SHIFT_COLOR, tokens)), "calm", PRIORITY.insight),
        )
      : []),
  ];
};

export const decision = (booth: Booth, event: PlayEvent, presented: State): BoothLine[] => {
  if (event.kind === "defensive_shift") return shift(booth, event);
  const pending = presented.pendingDecision;
  if (!pending) return [];
  const tokens = viewTokens(buildView(presented));
  const news = pbp(
    booth.deck.draw(BREAK.DECISION[pending.kind] ?? [], tokens),
    "engaged",
    PRIORITY.setup,
  );
  const talk = react(booth, "while_deciding", {}, secondsFor(news));
  if (talk.length) return [...news, ...talk];
  return [
    ...news,
    ...reply(
      color(once(booth, booth.deck.draw(BREAK.DECISION_REPLY, tokens)), "calm", PRIORITY.chatter),
    ),
  ];
};
