import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { CloseLook, Impression } from "../../closePitch/closeLook";
import type { Announcer, BoothLine, BoothRequest } from "../types";
import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import { CLOSE_PITCH, CLOSE_PITCH_SENTENCES, wordsOf } from "./phrases/closePitches";
import type { Tokens } from "./tokens";
import { flag } from "./tokens";
import { estimateSeconds } from "./words";

const WALT = "play_by_play";
const JIM = "color";
/** Seconds between one of them and the other. */
const TURN = 0.26;
/** Time kept for the shortest of their answers. */
const ANSWER = { play_by_play: 1.65, color: 1.35 };
/** In half zones: this near the edge it is worth naming, and this near nobody could be sure. */
const NEAR = 0.3;
const VERY_NEAR = 0.05;
/** A plain opinion may come back in a game, but not before this many others. */
const RESTING = 2;

/** Of the replays on which they don't disagree, how many begin with an invitation to look. */
const INVITED = 0.4;
/** How often a close pitch gets a remark when it is not shown again: more if one of them objects. */
const REMARK = { doubted: 0.65, agreed: 0.35 };

type Part = keyof (typeof CLOSE_PITCH)[Announcer];
type Bank = readonly (readonly [mood: string, template: string])[];

const other = (who: Announcer): Announcer => (who === WALT ? JIM : WALT);
const viewOf = (look: CloseLook, who: Announcer): Impression =>
  who === WALT ? look.walt : look.jim;

const thoughtTokens = (impression: Impression): Tokens => ({
  ifStrike: flag(impression === "strike"),
  ifBall: flag(impression === "ball"),
  ifUnsure: flag(impression === "unsure"),
});

/** What the replay makes true, as far as this one of them is concerned. */
const pictureTokens = (look: CloseLook, event: PlayEvent, who: Announcer): Tokens => {
  const result = event.kind === "pitch" ? event.result : null;
  const right = look.called === look.truth;
  return {
    ifStrike: flag(look.truth === "strike"),
    ifBall: flag(look.truth === "ball"),
    ifLow: flag(look.edge === "low"),
    ifHigh: flag(look.edge === "high"),
    ifSide: flag(look.edge === "inside" || look.edge === "outside"),
    ifNear: flag(Math.abs(look.off) <= NEAR),
    ifVeryNear: flag(Math.abs(look.off) <= VERY_NEAR),
    ifCalledRight: flag(right),
    ifMissed: flag(!right),
    ifIWasRight: flag(viewOf(look, who) === look.truth),
    ifIWasUnsure: flag(viewOf(look, who) === "unsure"),
    ifOtherRight: flag(viewOf(look, other(who)) === look.truth),
    ifStruckOut: flag(result === "strikeout"),
    ifWalked: flag(result === "walk"),
  };
};

const toldAs = (who: Announcer, text: string) => `close:${who}:${text}`;

/** What is only small talk, or a joke about the moment, is not worth hearing twice in a game. */
const unheard = ({ deck }: Booth, who: Announcer, part: Part): Bank =>
  CLOSE_PITCH[who][part].filter(([, template]) => !deck.hasTold(toldAs(who, wordsOf(template))));

const say = (
  { deck }: Booth,
  who: Announcer,
  bank: Bank,
  tokens: Tokens,
  maxSeconds: number,
  priority: number,
  resting = 0,
): BoothLine[] => {
  const templates = bank.map(([, template]) => template);
  const text = deck.draw(templates, tokens, { maxSeconds, strict: true, by: who, resting });
  if (!text) return [];
  deck.tell(toldAs(who, text));
  const mood = CLOSE_PITCH_SENTENCES[who].find((line) => line.text === text)?.mood;
  const energy = mood === "surprised" ? "engaged" : "calm";
  return who === WALT ? pbp(text, energy, priority) : color(text, energy, priority);
};

/** Seconds left for the other one, once these have been said. */
const after = (lines: BoothLine[], available: number): number =>
  lines.reduce((left, { text }) => left - estimateSeconds(text) - TURN, available);

const doubts = (look: CloseLook, who: Announcer): boolean => {
  const view = viewOf(look, who);
  return view !== "unsure" && view !== look.called;
};

/** Offline, a device may not have what they say over a replay. */
export const canDiscuss = ({ deck }: Booth): boolean =>
  ([WALT, JIM] as const).every((who) =>
    deck.offers(
      CLOSE_PITCH_SENTENCES[who].map(({ text }) => text),
      who,
    ),
  );

/** While the pitch comes in again: what it looked like the first time. */
export const breakdown = (booth: Booth, { close, available }: BoothRequest): BoothLine[] => {
  if (!close) return [];
  const { deck } = booth;
  const speak = (who: Announcer, bank: Bank, seconds: number, resting = 0) =>
    say(booth, who, bank, thoughtTokens(viewOf(close, who)), seconds, PRIORITY.setup, resting);
  const fresh = (who: Announcer, part: "invite" | "thought", seconds: number) =>
    speak(who, unheard(booth, who, part), seconds);
  /** Somebody asks for another look; Walt more often, since it is his broadcast to run. */
  const invite = (seconds: number): BoothLine[] => {
    const who = deck.roll("close:invite") < 0.65 ? WALT : JIM;
    const lines = fresh(who, "invite", seconds);
    return lines.length ? lines : speak(WALT, CLOSE_PITCH[WALT].invite, seconds);
  };

  // On a swing they have nothing to disagree about.
  if (close.about === "chase") return invite(available);

  // Opinions are what the replay is for: plain ones may come back later in a game.
  const opinion = (who: Announcer, seconds: number): BoothLine[] => {
    const lines = fresh(who, "thought", seconds);
    return lines.length ? lines : speak(who, CLOSE_PITCH[who].thought, seconds, RESTING);
  };
  const opinions = [close.walt, close.jim];
  if (opinions.includes("strike") && opinions.includes("ball")) {
    const first = opinion(WALT, available - TURN - ANSWER.color);
    const second = first.length ? opinion(JIM, after(first, available)) : [];
    if (first.length) return [...first, ...reply(second)];
  }
  // Whoever has it wrong speaks up, or owning up to it afterwards would come out of nowhere.
  const isWrong = (who: Announcer) => {
    const view = viewOf(close, who);
    return view !== "unsure" && view !== close.truth;
  };
  const roll = deck.roll("close:who") < 0.35 ? WALT : JIM;
  const who = isWrong(WALT) === isWrong(JIM) ? roll : isWrong(WALT) ? WALT : JIM;
  if (deck.roll("close:invited") < INVITED) {
    const invitation = speak(
      other(who),
      CLOSE_PITCH[other(who)].invite,
      available - TURN - ANSWER[who],
    );
    const guess = invitation.length ? opinion(who, after(invitation, available)) : [];
    if (guess.length) return [...invitation, ...reply(guess)];
  }
  const guess = opinion(who, available);
  return guess.length ? guess : invite(available);
};

/** With the ball standing at the zone: what it was, and what that says about the call. */
export const verdict = (booth: Booth, request: BoothRequest): BoothLine[] => {
  const { close, event, available } = request;
  if (!close) return [];
  const { deck } = booth;
  const wrong = (who: Announcer) => {
    const view = viewOf(close, who);
    return view !== "unsure" && view !== close.truth;
  };
  const speak = (who: Announcer, bank: Bank, seconds: number) =>
    say(booth, who, bank, pictureTokens(close, event, who), seconds, PRIORITY.setup);

  const bothWrong = wrong(WALT) && wrong(JIM);
  const chase = close.about === "chase";
  const ended = event.kind === "pitch" && event.result !== null;
  // Whoever had it wrong gets to answer for it.
  const opener =
    bothWrong || wrong(WALT)
      ? JIM
      : wrong(JIM) || (ended && !chase) || deck.roll("close:opener") < 0.55
        ? WALT
        : JIM;
  const answerer = other(opener);
  const right = close.called === close.truth;
  const pictureFor = (who: Announcer): Bank => {
    const shows = CLOSE_PITCH[who];
    if (chase) return shows.chase;
    if (bothWrong && shows.bothWrong.length) return shows.bothWrong;
    return right ? shows.right : shows.missed;
  };
  const isFresh = (who: Announcer): boolean =>
    pictureFor(who).some(([, template]) => !deck.hasTold(toldAs(who, wordsOf(template))));
  // Rather the other voice than the same words again.
  const repeats = !isFresh(opener) && isFresh(answerer);
  const picture = repeats ? [] : pictureFor(opener);
  const room = available - TURN - ANSWER[answerer];
  // The end of an at-bat gets a word of its own, from whoever has nothing to answer for.
  const flavour =
    right && !chase && wrong(answerer) ? speak(opener, unheard(booth, opener, "ending"), room) : [];
  const first = flavour.length ? flavour : speak(opener, picture, room);
  // On quicker broadcasts there may be time for one line only.
  const lines = first.length ? first : speak(opener, picture, available);
  if (!lines.length) {
    // Nothing fits, is new or was recorded in that voice: the other one takes it, mistakes included.
    const alone = speak(answerer, pictureFor(answerer), available);
    if (!alone.length || !wrong(answerer)) return alone;
    const ownUp = CLOSE_PITCH[answerer].ownUp.filter(([, words]) => !words.includes("ifOther"));
    const owned = speak(answerer, ownUp, after(alone, available));
    return [...alone, ...reply(owned)];
  }

  const left = after(lines, available);
  const answer = (part: Part) => speak(answerer, unheard(booth, answerer, part), left);
  if (wrong(answerer))
    return [...lines, ...reply(speak(answerer, CLOSE_PITCH[answerer].ownUp, left))];
  if (chase) return [...lines, ...reply(answer("chaseAnswer"))];
  const ending = answer("ending");
  return [...lines, ...reply(ending.length ? ending : answer("agree"))];
};

/**
 * One of them on a close pitch that is not shown again: how it looked, never how it was. Rolls
 * nothing unless there is such a pitch.
 */
export const wantsRemark = (
  { deck }: Booth,
  { close, shownAgain }: BoothRequest,
): Announcer | null => {
  if (!close || shownAgain || close.about === "chase") return null;
  const [walt, jim] = [doubts(close, WALT), doubts(close, JIM)];
  if (deck.roll("close:remark") > (walt || jim ? REMARK.doubted : REMARK.agreed)) return null;
  if (walt !== jim) return walt ? WALT : JIM;
  return deck.roll("close:who") < 0.35 ? WALT : JIM;
};

export const remark = (
  booth: Booth,
  who: Announcer,
  { close }: BoothRequest,
  available: number,
): BoothLine[] => {
  if (!close) return [];
  const tokens = thoughtTokens(viewOf(close, who));
  return say(booth, who, unheard(booth, who, "thought"), tokens, available, PRIORITY.insight);
};
