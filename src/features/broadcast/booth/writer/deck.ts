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
}

export const createDeck = (seed: string): Deck => {
  const lastUsed = new Map<string, number>();
  const told = new Set<string>();
  let clock = 0;
  const hash = (label: string) => parseInt(fnv1a(`${clock}|${seed}|${label}`), 16) / 0xffffffff;

  return {
    draw(bank, tokens, { maxSeconds = Infinity, strict = false } = {}) {
      clock++;
      const options = bank
        .filter((template) => canFill(template, tokens))
        .map((template) => {
          const text = sentenceCase(fill(template, tokens));
          return { template, text, seconds: estimateSeconds(text) };
        });
      if (options.length === 0) return null;
      const fitting = options.filter((o) => o.seconds <= maxSeconds);
      if (fitting.length === 0 && strict) return null;
      const pool = fitting.length
        ? fitting
        : [options.reduce((a, b) => (b.seconds < a.seconds ? b : a))];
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
    roll(label) {
      clock++;
      return hash(label);
    },
    hasTold: (fact) => told.has(fact),
    tell: (fact) => void told.add(fact),
  };
};
