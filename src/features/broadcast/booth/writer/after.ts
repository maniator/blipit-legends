import type { BoothLine } from "@feat/broadcast/booth/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import type {
  PitchEvent,
  ShiftEvent,
  StealEvent,
  SubstitutionEvent,
} from "@feat/gameplay/context/playEvents";

import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import { spokenPlayer, spokenTeam } from "./names";
import * as BREAK from "./phrases/breaks";
import * as REACT from "./phrases/reactions";
import { reactionTokens, settledState } from "./plays";
import type { Tokens } from "./tokens";
import { teamTokens, viewTokens } from "./tokens";
import { buildView, largestDeficit } from "./view";
import { plural, spell } from "./words";

/** How likely Josie is to have something to say about a play, 0–1. */
const appetite = (booth: Booth, event: PitchEvent, significance: number): number => {
  if (!event.result) return 0;
  const base = booth.style === "radio" ? 0.3 : 0.22;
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

const steal = (booth: Booth, event: StealEvent): BoothLine[] => {
  if (booth.deck.roll("steal") > 0.6) return [];
  const bank = event.success ? REACT.STEAL_REACTION.safe : REACT.STEAL_REACTION.out;
  const text = booth.deck.draw(bank, viewTokens(buildView(settledState(event))), {
    maxSeconds: booth.available,
    strict: true,
  });
  return color(text, "engaged", PRIORITY.insight);
};

export const aftermath = (booth: Booth, event: PlayEvent, significance: number): BoothLine[] => {
  if (event.kind === "steal") return steal(booth, event);
  if (event.kind !== "pitch" || !event.result || event.endsGame) return [];
  const { deck } = booth;
  if (deck.roll("aftermath") > appetite(booth, event, significance)) return [];

  const { battingTeam: team, before, after } = event;
  const other = (1 - team) as 0 | 1;
  const tokens = reactionTokens(booth, event);
  const fit = { maxSeconds: booth.available, strict: true };
  const energy = significance > 0.7 ? "excited" : "engaged";
  const say = (bank: readonly string[] | undefined, extra: Tokens = {}) =>
    bank ? color(deck.draw(bank, { ...tokens, ...extra }, fit), energy, PRIORITY.insight) : [];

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
  return say(REACT.REACTION[event.result]);
};

/** General remarks wear out fast: one airing per game. */
const once = (booth: Booth, text: string | null): string | null => {
  if (!text || booth.deck.hasTold(text)) return null;
  booth.deck.tell(text);
  return text;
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
  return [
    ...pbp(deck.draw(news, tokens), "engaged", PRIORITY.call),
    ...(pitching ? pbp(deck.draw(BREAK.PITCHER_EXIT, tokens), "calm", PRIORITY.setup) : []),
    ...reply(color(once(booth, deck.draw(view, tokens)), "calm", PRIORITY.insight)),
  ];
};

const shift = (booth: Booth, event: ShiftEvent): BoothLine[] => {
  const tokens = viewTokens(buildView(event.after));
  const bank = event.on ? BREAK.SHIFT_ON : BREAK.SHIFT_OFF;
  return [
    ...pbp(booth.deck.draw(bank, tokens), "calm", PRIORITY.setup),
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
  return [
    ...pbp(booth.deck.draw(BREAK.DECISION[pending.kind] ?? [], tokens), "engaged", PRIORITY.setup),
    ...reply(
      color(once(booth, booth.deck.draw(BREAK.DECISION_REPLY, tokens)), "calm", PRIORITY.chatter),
    ),
  ];
};

export const halfBreak = (booth: Booth, presented: State): BoothLine[] => {
  const { deck } = booth;
  booth.sinceReset = 0;
  // `presented` is already in the new half; describe the one that just finished.
  const next = presented.atBat;
  const team = (1 - next) as 0 | 1;
  const inning = next === 1 ? presented.inning : presented.inning - 1;
  if (inning < 1) return [];
  const finished = buildView({ ...presented, inning, atBat: team });
  const reached = presented.playLog.filter((p) => p.inning === inning && p.half === team);
  const walks = reached.filter((p) => p.event === 4).length;
  const hits = reached.length - walks;
  const runs = presented.inningRuns[team][inning - 1] ?? 0;
  const tokens: Tokens = {
    ...viewTokens(finished),
    point: next === 1 ? "middle" : "end",
    runsWord: plural(runs, "run"),
    hitsWord: hits > 0 ? plural(hits, "hit") : "no hits",
  };
  const order = presented.lineupOrder[next];
  const due = [0, 1, 2].map((i) => {
    const id = order[(presented.batterIndex[next] + i) % Math.max(1, order.length)];
    return id ? spokenPlayer(presented, next, id).short : "";
  });
  const quiet = runs === 0 && reached.length === 0 && inning <= 9;
  const recap = runs > 0 ? BREAK.HALF_RUNS : quiet ? BREAK.HALF_IN_ORDER : BREAK.HALF_EMPTY;
  const ahead: Tokens = {
    next: spokenTeam(presented.teamLabels[next]).short,
    due: due.every(Boolean) ? `${due[0]}, ${due[1]}, and ${due[2]}` : undefined,
  };
  const chat = deck.roll("break") < 0.45 ? deck.draw(BREAK.BREAK_COLOR, tokens) : null;
  return [
    ...pbp(deck.draw(recap, tokens), "calm", PRIORITY.setup),
    ...pbp(deck.draw(BREAK.LINE_AT_BREAK, tokens), "engaged", PRIORITY.score),
    ...color(once(booth, chat), "calm", PRIORITY.chatter),
    ...pbp(deck.draw(BREAK.DUE_UP, ahead), "calm", PRIORITY.insight),
  ];
};

export const stretch = (booth: Booth): BoothLine[] => [
  ...pbp(booth.deck.draw(BREAK.STRETCH, {}), "engaged", PRIORITY.setup),
  ...reply(color(booth.deck.draw(BREAK.STRETCH_REPLY, {}), "calm", PRIORITY.insight)),
];
