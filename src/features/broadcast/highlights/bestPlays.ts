import { significanceOf } from "@feat/broadcast/timeline/significance";
import type { PitchEvent, PlayEvent, StealEvent } from "@feat/gameplay/context/playEvents";

export type Highlight = PitchEvent | StealEvent;

export interface BestPlays {
  plays: readonly Highlight[];
  /** The game was opened from a save partway, so earlier plays are missing. */
  partial: boolean;
}

/** Plays remembered while a game goes on. The least of them make way for better ones. */
const KEEP = 40;
/** Longest and shortest reel, where the game offers enough. */
const MOST = 8;
const FEWEST = 5;
/** Runs tell the story of a game better than a strikeout, above all those that turn it. */
const FOR_SCORING = 0.2;
const FOR_TURNING = 0.2;
/** Big enough to be shown for its own sake, and big enough to fill a short reel. */
const WORTH_SHOWING = 0.33;
const WORTH_KEEPING = 0.2;
/** No more than this many of one kind, so a pitchers' duel is not eight strikeouts. */
const MOST_ALIKE = 2;
const PLENTIFUL = new Set(["strikeout", "steal", "walk", "double_play"]);
/** They can matter a lot and are still nothing to look at, unless somebody scores. */
const PLAIN = new Set(["reached_on_error", "walk", "ground_out", "fielders_choice"]);

const kindOf = (play: Highlight): string => (play.kind === "steal" ? "steal" : (play.result ?? ""));

const isPlain = (play: Highlight): boolean =>
  PLAIN.has(kindOf(play)) && play.runs === 0 && !play.endsGame;

/** Ties the game or puts the batting side ahead. */
const turnsGame = ({ before, after, battingTeam: team }: Highlight): boolean => {
  const lead = ({ score }: typeof before): number => score[team] - score[1 - team];
  return (lead(before) < 0 && lead(after) >= 0) || (lead(before) === 0 && lead(after) > 0);
};

const worthOf = (play: Highlight): number =>
  significanceOf(play) +
  (play.runs > 0 ? FOR_SCORING : 0) +
  (play.runs > 0 && turnsGame(play) ? FOR_TURNING : 0);

const isCandidate = (event: PlayEvent): event is Highlight =>
  (event.kind === "steal" || (event.kind === "pitch" && event.result !== null)) &&
  worthOf(event) >= WORTH_KEEPING &&
  !isPlain(event);

const byWorth = (a: Highlight, b: Highlight): number => worthOf(b) - worthOf(a) || a.seq - b.seq;
const inOrder = (a: Highlight, b: Highlight): number => a.seq - b.seq;

/** Opened from a save after somebody had already pitched. */
const isPartway = ({ after }: PlayEvent): boolean =>
  after.inning > 1 || after.atBat !== 0 || after.pitcherPitchCount.some((count) => count > 0);

/** Whether earlier plays are missing, going by the last new or restored game. */
export const joinsPartway = (known: boolean, events: readonly PlayEvent[]): boolean => {
  const opened = events.findLast(({ kind }) => kind === "session");
  return opened ? isPartway(opened) : known;
};

/** Adds what just happened to the plays worth remembering. A new or restored game starts over. */
export const rememberPlays = (
  known: readonly Highlight[],
  events: readonly PlayEvent[],
): readonly Highlight[] => {
  const start = events.findLastIndex(({ kind }) => kind === "session") + 1;
  const fresh = events.slice(start).filter(isCandidate);
  if (start === 0 && !fresh.length) return known;
  const all = [...(start > 0 ? [] : known), ...fresh];
  return all.length <= KEEP ? all : all.sort(byWorth).slice(0, KEEP).sort(inOrder);
};

/** The play that put the winner ahead for good. */
const decider = (plays: readonly Highlight[]): Highlight | undefined => {
  const final = plays[plays.length - 1]?.after.score;
  if (!final || final[0] === final[1]) return undefined;
  const winner = final[0] > final[1] ? 0 : 1;
  return plays.findLast(({ before, after }) => {
    const lead = ({ score }: typeof before): number => score[winner] - score[1 - winner];
    return lead(before) <= 0 && lead(after) > 0;
  });
};

/** The best plays of a finished game, in the order they happened. */
export const pickHighlights = (plays: readonly Highlight[]): Highlight[] => {
  const picked: Highlight[] = [];
  const decisive = decider(plays);
  const ranked = [...plays].sort(byWorth);
  if (decisive) ranked.unshift(decisive);
  for (const play of ranked) {
    if (picked.length === MOST) break;
    if (picked.length >= FEWEST && worthOf(play) < WORTH_SHOWING) break;
    if (picked.includes(play)) continue;
    const kind = kindOf(play);
    const alike = picked.filter((other) => kindOf(other) === kind).length;
    if (PLENTIFUL.has(kind) && alike >= MOST_ALIKE && !play.endsGame) continue;
    picked.push(play);
  }
  return picked.sort(inOrder);
};
