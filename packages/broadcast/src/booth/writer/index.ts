import type { State } from "@feat/gameplay/context/index";
import { isSubstitution } from "@feat/gameplay/context/playEvents";

import type { ClipLibrary } from "../recorded/library";
import type {
  Announcer,
  BoothLine,
  BoothRequest,
  CommentaryStyle,
  CommentaryWriter,
} from "../types";
import * as after from "./after";
import { createBanterDirector } from "./banter/director";
import type { BanterHistory } from "./banter/history";
import { createHistory } from "./banter/history";
import * as closePitch from "./closePitch";
import type { Booth } from "./context";
import { PRIORITY } from "./context";
import { createDeck } from "./deck";
import { decision, managerStory, substitution } from "./dugout";
import { halfBreak, stretch } from "./halfInning";
import { createMemory } from "./memory";
import * as outs from "./outs";
import * as plays from "./plays";
import * as pregame from "./pregame";
import * as setup from "./setup";
import { estimateSeconds, secondsFor } from "./words";
import { final } from "./wrapup";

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

/** Seconds the next hitter's introduction needs. */
const NEXT_SECONDS = 5;

/** Finishes a thought about the last play before moving on. */
const withStory = (booth: Booth, next: () => BoothLine[]): BoothLine[] => {
  const story = managerStory(booth, NEXT_SECONDS);
  booth.available -= secondsFor(story);
  return [...story, ...next()];
};

/** A run gets the whole wait to itself, so Jim follows on directly if there is time left. */
const withReaction = (booth: Booth, request: BoothRequest, call: BoothLine[]): BoothLine[] => {
  const { event } = request;
  if (event.kind !== "pitch" || event.runs === 0 || event.result === "homerun") return call;
  booth.available -= secondsFor(call);
  return [...call, ...after.aftermath(booth, request)];
};

const compose = (booth: Booth, request: BoothRequest): BoothLine[] => {
  const { beat, event, presented } = request;
  switch (beat) {
    case "welcome":
      return setup.welcome(booth, presented);
    case "starters":
      return pregame.starters(booth, presented);
    case "lineup_away":
      return pregame.lineup(booth, presented, 0);
    case "lineup_home":
      return pregame.lineup(booth, presented, 1);
    case "matchup":
      return withStory(booth, () => setup.matchup(booth, presented));
    case "between_pitches":
      return setup.betweenPitches(booth, presented);
    case "windup":
      return setup.windup(booth, presented);
    case "contact":
      if (event.kind === "steal") return plays.runnerGoes(booth);
      if (event.kind !== "pitch" || !event.contact) return [];
      return plays.contact(booth, presented, event.contact, request.ball);
    case "caught":
      return event.kind === "pitch" ? plays.catchMade(booth, event, request.ball) : [];
    case "first_out":
      return event.kind === "pitch" ? outs.firstOut(booth, event) : [];
    case "second_out":
      return event.kind === "pitch" ? outs.secondOut(booth, event) : [];
    case "result":
      // For anything but a play, the news is the move itself.
      if (isSubstitution(event)) return substitution(booth, event);
      if (event.kind === "defensive_shift") return decision(booth, event, presented);
      if (event.kind === "steal") return plays.stealResult(booth, event);
      if (event.kind !== "pitch") return [];
      return withReaction(booth, request, plays.pitchResult(booth, event, request));
    case "aftermath":
      return after.aftermath(booth, request);
    case "breakdown":
      return closePitch.breakdown(booth, request);
    case "verdict":
      return closePitch.verdict(booth, request);
    case "substitution":
      return isSubstitution(event) ? substitution(booth, event) : [];
    case "decision":
      return decision(booth, event, presented);
    case "half_break":
      return withStory(booth, () => halfBreak(booth, presented));
    case "stretch":
      return stretch(booth);
    case "final":
      return final(booth, presented);
  }
};

/** "Two down.", or any other way to give the number of outs. */
const OUTS = /\b(one|two) (outs?|down|away|gone)\b/i;

/** Beats that follow the reveal. A pending decision or a windup still has a secret to keep. */
const isPublic = ({ beat, event }: BoothRequest): boolean =>
  beat === "result" ||
  beat === "caught" ||
  beat === "aftermath" ||
  beat === "substitution" ||
  event.kind === "defensive_shift" ||
  event.kind === "session";

/** Whether both batting orders of this game can be read out in the seconds they get. */
export const canReadLineups = (
  state: State,
  {
    style,
    seconds,
    recordings,
  }: { style: CommentaryStyle; seconds: number; recordings?: ClipLibrary },
): boolean => {
  // A writer of its own, so the one on the air has used up none of its words.
  const writer = createCommentaryWriter(createHistory(), recordings);
  writer.reset(state);
  const event = { kind: "session", seq: 0, before: state, after: state } as const;
  const request = { event: { ...event, inning: 1, battingTeam: 0 as const }, presented: state };
  return (["lineup_away", "lineup_home"] as const).every(
    (beat) =>
      writer.write({ ...request, beat, available: seconds, style, significance: 0 }).length > 0,
  );
};

const seedOf = (state: State | null): string =>
  state ? (state.gameInstanceId ?? state.teamLabels.join("|")) : "booth";

/** The words depend only on the game and on `history`, what this listener has heard before. */
export const createCommentaryWriter = (
  history: BanterHistory = createHistory(),
  recordings?: ClipLibrary,
): CommentaryWriter => {
  /** The recorded two stay for the whole game: a missing line is better than another voice. */
  let staysRecorded = false;
  const recorded = () => {
    if (!recordings || !opened) return null;
    staysRecorded ||= recordings.covers(opened.style);
    return staysRecorded ? recordings : null;
  };
  const repertoire = {
    active: () => recorded() !== null,
    has: (text: string, by: Announcer) => (recorded()?.find(by, text) ?? null) !== null,
  };
  const sayableBy = ({ speaker, text }: BoothLine) =>
    recorded() === null || recorded()?.find(speaker, text) !== null;
  /** Points each line at its recordings. */
  const cast = (line: BoothLine): BoothLine => {
    const clips = recorded()?.find(line.speaker, line.text);
    return clips ? { ...line, clips } : line;
  };
  const converse = (state: State | null) => {
    history.open(seedOf(state));
    return createBanterDirector(createDeck(`${seedOf(state)}:banter`), history, sayableBy);
  };
  const fresh = (state: State | null): Booth => ({
    deck: createDeck(seedOf(state), repertoire),
    banter: converse(state),
    memory: createMemory(),
    style: "television" as CommentaryStyle,
    recorded: repertoire.active,
    available: 0,
    caught: null,
    outs: null,
    going: null,
    outsTold: false,
    outsFollow: false,
    sinceReset: 0,
    remarks: 0,
    lastRemark: new Map(),
  });
  let opened: Booth | null = null;

  return {
    reset(state) {
      staysRecorded = false;
      opened = fresh(state);
    },
    aired(beat) {
      if (beat === "starters") opened?.deck.tell(pregame.STARTERS_TOLD);
    },
    write(request) {
      const booth = (opened ??= fresh(null));
      booth.style = request.style;
      booth.available = request.available;
      booth.outsFollow = request.outsFollow ?? false;
      const lines = compose(booth, request);
      if (request.beat === "caught" || request.beat === "result")
        booth.outsTold = lines.some(({ text }) => OUTS.test(text));
      if (isPublic(request)) booth.memory.watched(request.event);
      // A batting order has already been fitted, and must not lose anybody.
      const whole = request.beat === "lineup_away" || request.beat === "lineup_home";
      const fitted = whole ? lines : fitToTime(lines, request.available);
      return booth.banter.settle(fitted).map(cast);
    },
  };
};
