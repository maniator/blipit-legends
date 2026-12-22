import type { BoothLine } from "@feat/broadcast/booth/types";

import type { Deck } from "../deck";
import type { Tokens } from "../tokens";
import { canFill, fill } from "../tokens";
import { secondsFor, sentenceCase } from "../words";
import type { BanterHistory } from "./history";
import { BANTER } from "./index";
import type { Exchange, Moment, Slot } from "./parse";

export interface Occasion {
  slot: Slot;
  moments: readonly Moment[];
  seconds: number;
  priority: number;
  tokens?: Tokens;
}

/** Chooses what the two of them talk about. */
export interface BanterDirector {
  /** A pitch went by. Callbacks and the next part of a story wait for a few of these. */
  tick(): void;
  /** Pitches since they last chatted. */
  quietFor(): number;
  /** A story is open and enough has happened since its last part. */
  storyDue(): boolean;
  /** Empty when nothing fits. The whole exchange fits or none of it is offered. */
  choose(occasion: Occasion): BoothLine[];
  /** Take the lines about to air. An exchange that lost any of its lines is withdrawn. */
  settle(lines: BoothLine[]): BoothLine[];
}

/** Pitches to wait before picking a thread back up. */
const STORY_GAP = 4;
const CALLBACK_GAP = 40;
/** Exchanges before the same subject may come up again. */
const TOPIC_SPACING = 6;
/** Josie's old pitcher is a treat, so she is rationed outside the longer stories. */
const BEV_LIMIT = 2;

const isStory = (e: Exchange) => e.id.startsWith("story_");
const isReaction = (e: Exchange) => e.when.startsWith("after_");
const mentionsBev = (e: Exchange) => !isStory(e) && e.lines.some((l) => /\bBev\b/.test(l.text));
const BY_ID = new Map(BANTER.map((e) => [e.id, e]));

interface Offer {
  exchange: Exchange;
  lines: BoothLine[];
}

export const createBanterDirector = (
  deck: Deck,
  history: BanterHistory,
  sayable: (line: BoothLine) => boolean = () => true,
): BanterDirector => {
  /** Exchange id to the pitch it aired on. */
  const aired = new Map<string, number>();
  const topics: string[] = [];
  let clock = 0;
  let last = -Infinity;
  let offered: Offer | null = null;

  // Rejoining a game: whatever was said before counts as said a while ago.
  for (const { id } of BANTER) if (history.gamesAgo(id) === 0) aired.set(id, -CALLBACK_GAP);

  /** The story in progress. Only one is told at a time. */
  const openStory = (): Exchange | undefined =>
    BANTER.find((e) => isStory(e) && e.after && aired.has(e.after) && !aired.has(e.id));

  const ready = (e: Exchange): boolean => {
    if (!e.after) return true;
    const since = aired.get(e.after);
    if (since === undefined) return false;
    return clock - since >= (isStory(e) ? STORY_GAP : isReaction(e) ? 0 : CALLBACK_GAP);
  };

  const clashes = (e: Exchange): boolean =>
    e.not.some((id) => aired.has(id)) ||
    [...aired.keys()].some((id) => BY_ID.get(id)?.not.includes(e.id)) ||
    (!e.after && topics.slice(-TOPIC_SPACING).includes(e.topic)) ||
    (mentionsBev(e) &&
      [...aired.keys()].filter((id) => mentionsBev(BY_ID.get(id)!)).length >= BEV_LIMIT);

  /** Lower airs first: finish what was started, then what this listener has not heard for longest. */
  const rank = (e: Exchange): number => {
    if (e.after) return -1;
    const ago = history.gamesAgo(e.id);
    return ago === null ? 0 : 1 / Math.max(1, ago);
  };

  const offer = (pool: Offer[]): BoothLine[] => {
    offered = pool[Math.min(pool.length - 1, Math.floor(deck.roll("banter") * pool.length))];
    return offered.lines;
  };

  return {
    tick: () => void clock++,
    quietFor: () => clock - last,
    storyDue() {
      const next = openStory();
      return next !== undefined && ready(next);
    },
    choose({ slot, moments, seconds, priority, tokens = {} }) {
      const busy = openStory() !== undefined;
      const tooLate = moments.includes("late");
      const options = BANTER.filter(
        (e) =>
          e.slot === slot &&
          moments.includes(e.when) &&
          !aired.has(e.id) &&
          !(isStory(e) && !e.after && (busy || tooLate)) &&
          ready(e) &&
          !clashes(e) &&
          e.lines.every((l) => canFill(l.text, tokens)),
      )
        .map((exchange) => ({
          exchange,
          lines: exchange.lines.map(
            ({ speaker, text, energy }, i): BoothLine => ({
              speaker,
              text: sentenceCase(fill(text, tokens)),
              energy,
              priority,
              ...(i > 0 ? { reply: true } : {}),
            }),
          ),
        }))
        .filter(({ lines }) => secondsFor(lines) <= seconds && lines.every(sayable));
      if (options.length === 0) return [];

      const best = Math.min(...options.map((o) => rank(o.exchange)));
      const fresh = options.filter((o) => rank(o.exchange) === best);
      // Every game should have a story in it, so an unopened one gets a head start.
      const tales = fresh.filter((o) => isStory(o.exchange) && !o.exchange.after);
      if (tales.length && deck.roll("story") < 0.3) return offer(tales);
      // What fits this very moment beats what could be said any time, two times in three.
      const apt = fresh.filter((o) => o.exchange.when !== "any");
      const pool = apt.length && deck.roll("apt") < 0.67 ? apt : fresh;
      return offer(pool);
    },
    settle(lines) {
      if (!offered) return lines;
      const { exchange, lines: said } = offered;
      offered = null;
      if (!said.every((line) => lines.includes(line)))
        return lines.filter((line) => !said.includes(line));
      aired.set(exchange.id, clock);
      topics.push(exchange.topic);
      last = clock;
      history.heard(exchange.id);
      return lines;
    },
  };
};
