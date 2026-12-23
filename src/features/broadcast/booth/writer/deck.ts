import type { Announcer } from "@feat/broadcast/booth/types";

import { fnv1a } from "@storage/hash";

import type { Tokens } from "./tokens";
import { canFill, fill } from "./tokens";
import { estimateSeconds, sentenceCase } from "./words";

/**
 * Deterministic variety. Among the templates that fit the facts and the time, prefer the ones
 * not heard for longest and let a hash choose between them, so a game never sounds shuffled by
 * chance but replays identically.
 */
export interface Deck {
  /** Null when nothing in the bank fits the facts. */
  draw(bank: readonly string[], tokens: Tokens, options?: DrawOptions): string | null;
  /** Whether each of these can be said: with recordings, every one of them has to be at hand. */
  offers(texts: readonly string[], by: Announcer): boolean;
  /** Repeatable 0–1 roll that moves on with each call. */
  roll(label: string): number;
  hasTold(fact: string): boolean;
  tell(fact: string): void;
}

export interface DrawOptions {
  /** Prefer lines that can be said in this long. */
  maxSeconds?: number;
  /** Return null, rather than the shortest line, when nothing is short enough. */
  strict?: boolean;
  /** Leave out this many of the lines last heard from this bank, even if nothing else fits. */
  resting?: number;
  /** Who will say it. Walt, unless told otherwise. */
  by?: Announcer;
}

/** While the booth is recorded, the only words there are. */
export interface Repertoire {
  active(): boolean;
  has(text: string, by: Announcer): boolean;
}

/** Names are recorded as surnames, so on those broadcasts that is what everybody goes by. */
const surnamesOnly = (tokens: Tokens): Tokens => {
  const batter = tokens.batterLast ?? tokens.batter;
  const pitcher = tokens.pitcherLast ?? tokens.pitcher;
  return {
    ...(batter && { batter, batterFull: batter }),
    ...(pitcher && { pitcher, pitcherFull: pitcher }),
  };
};

export const createDeck = (seed: string, recorded?: Repertoire): Deck => {
  const lastUsed = new Map<string, number>();
  const told = new Set<string>();
  let clock = 0;
  const hash = (label: string) => parseInt(fnv1a(`${clock}|${seed}|${label}`), 16) / 0xffffffff;

  return {
    draw(bank, tokens, options = {}) {
      const { maxSeconds = Infinity, strict = false, by = "play_by_play", resting = 0 } = options;
      clock++;
      const limited = recorded?.active() ?? false;
      // Calls that name nobody are for the recordings, which cannot know every player.
      const facts = {
        ...tokens,
        ...(limited ? surnamesOnly(tokens) : {}),
        ifRecorded: limited ? "" : undefined,
      };
      const tooSoon = bank
        .filter((template) => lastUsed.has(template))
        .sort((a, b) => lastUsed.get(b)! - lastUsed.get(a)!)
        .slice(0, resting);
      const lines = bank
        .filter((template) => canFill(template, facts) && !tooSoon.includes(template))
        .map((template) => {
          const text = sentenceCase(fill(template, facts));
          return { template, text, seconds: estimateSeconds(text) };
        })
        .filter(({ text }) => !limited || recorded?.has(text, by));
      if (lines.length === 0) return null;
      const fitting = lines.filter((o) => o.seconds <= maxSeconds);
      if (fitting.length === 0 && strict) return null;
      const pool = fitting.length
        ? fitting
        : [lines.reduce((a, b) => (b.seconds < a.seconds ? b : a))];
      const byAge = pool.sort(
        (a, b) =>
          (lastUsed.get(a.template) ?? 0) - (lastUsed.get(b.template) ?? 0) ||
          (a.template < b.template ? -1 : 1),
      );
      const unheard = byAge.filter((o) => !lastUsed.has(o.template));
      const fresh = unheard.length
        ? unheard
        : byAge.slice(0, Math.max(1, Math.ceil(byAge.length / 3)));
      const chosen = fresh[Math.min(fresh.length - 1, Math.floor(hash("draw") * fresh.length))];
      lastUsed.set(chosen.template, clock);
      return chosen.text;
    },
    offers: (texts, by) => !recorded?.active() || texts.every((text) => recorded.has(text, by)),
    roll(label) {
      clock++;
      return hash(label);
    },
    hasTold: (fact) => told.has(fact),
    tell: (fact) => void told.add(fact),
  };
};
