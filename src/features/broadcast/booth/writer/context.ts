import type { BoothLine, BoothRequest, CommentaryStyle, Energy } from "@feat/broadcast/booth/types";

import type { BanterDirector } from "./banter/director";
import type { Deck } from "./deck";
import type { BoothMemory } from "./memory";

/** Where the pitch crossed, when the presentation knows. Without it the booth never says. */
export type PitchSpot = "low" | "high" | "inside" | "outside" | "middle";
export type BattedBall = NonNullable<BoothRequest["ball"]>;

export interface Booth {
  deck: Deck;
  banter: BanterDirector;
  memory: BoothMemory;
  style: CommentaryStyle;
  /** Only recorded words can be said, and players go by their surnames. */
  recorded(): boolean;
  available: number;
  /** The outs are told by what follows, so the play leaves them out. */
  outsFollow: boolean;
  /** Matchups since the score was last given. */
  sinceReset: number;
  /** Remarks made so far, for spacing out the same kind. */
  remarks: number;
  lastRemark: Map<string, number>;
}

export const PRIORITY = { call: 10, run: 9, score: 8, setup: 6, insight: 4, chatter: 2 } as const;

export const pbp = (text: string | null, energy: Energy, priority: number): BoothLine[] =>
  text ? [{ speaker: "play_by_play", text, energy, priority }] : [];

export const color = (text: string | null, energy: Energy, priority: number): BoothLine[] =>
  text ? [{ speaker: "color", text, energy, priority }] : [];

/** Marks lines that answer the one before them, and are dropped along with it. */
export const reply = (lines: BoothLine[]): BoothLine[] =>
  lines.map((line) => ({ ...line, reply: true }));

/** Mood before the pitch, from what is at stake and never from what is about to happen. */
export const mood = (leverage: number): Energy =>
  leverage > 0.75 ? "excited" : leverage > 0.45 ? "engaged" : "calm";
