import type { OrganPiece } from "@blipit/scene3d/timeline/types";

/**
 * Compact notation for the ballpark organ.
 *
 * Melody: bars separated by `|`. Each token is a length (`w h q e s`, `t` = triplet eighth,
 * `.` = dotted), then a pitch such as `C5`, `F#4`, `Bb4`, or `r` for a rest. `~` ties a note to
 * the next one. Chords: one group per bar, sharing the bar equally. Every bar must add up.
 */
export type Accompaniment = "march" | "waltz" | "stride" | "jig" | "sustain" | "pulse" | "none";

export interface Tune {
  id: string;
  piece: OrganPiece;
  title: string;
  /** "Original", or composer and year for a public-domain melody. */
  source: string;
  bpm: number;
  /** Quarter notes per bar. */
  meter: 2 | 3 | 4;
  /** Quarter notes of melody before the first full bar. */
  pickup?: number;
  key: string;
  melody: string;
  chords: string;
  accompaniment: Accompaniment;
  swing?: boolean;
  /** Bars per phrase; music may only be shortened at a phrase end. */
  phrase?: number;
  /** Crowd claps for one bar, evenly spaced: `x` claps, `.` rests. Repeats every bar. */
  claps?: string;
  /** What the crowd shouts on the last beat. */
  shout?: "hey" | "charge";
  /** The crowd has a recorded part, so it is always played in the written key and tempo. */
  sung?: boolean;
  /** A complete phrase of a few seconds, heard once and only when no longer tune fits. */
  brief?: boolean;
}

export type OrganPart = "lead" | "chord" | "bass";

export interface Note {
  /** Quarter notes from the start. */
  at: number;
  length: number;
  midi: number;
  part: OrganPart;
}

const LENGTHS: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 1 / 3 };
const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTALS: Record<string, number> = { "": 0, "#": 1, b: -1 };
const TOKEN = /^([whqest])(\.?)(?:r|([A-G])([#b]?)(\d))(~?)$/;
const CHORD = /^([A-G])([#b]?)(m7|maj7|dim|7|m|6|)$/;
const QUALITIES: Record<string, readonly number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "7": [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  "6": [0, 4, 7, 9],
  dim: [0, 3, 6, 9],
};

export interface Chord {
  root: number;
  intervals: readonly number[];
}

export const parseChord = (symbol: string): Chord => {
  const match = CHORD.exec(symbol);
  if (!match) throw new Error(`Unknown chord "${symbol}"`);
  return {
    root: (STEPS[match[1]] + ACCIDENTALS[match[2]] + 12) % 12,
    intervals: QUALITIES[match[3]],
  };
};

const bars = (text: string): string[][] =>
  text
    .split("|")
    .map((bar) => bar.trim().split(/\s+/).filter(Boolean))
    .filter((bar) => bar.length > 0);

/** Later off-beat eighths, as a swing player would place them. */
const swingAt = (at: number): number => {
  const beat = Math.floor(at + 1e-6);
  const within = at - beat;
  return Math.abs(within - 0.5) < 1e-6 ? beat + 2 / 3 : at;
};

export const parseMelody = (tune: Tune): Note[] => {
  const notes: Note[] = [];
  const pickup = tune.pickup ?? 0;
  let at = 0;
  let tied = false;
  bars(tune.melody).forEach((bar, index) => {
    const start = at;
    for (const token of bar) {
      const match = TOKEN.exec(token);
      if (!match) throw new Error(`${tune.id}: bad note "${token}"`);
      const [, unit, dot, letter, accidental, octave, tie] = match;
      const length = LENGTHS[unit] * (dot ? 1.5 : 1);
      if (letter) {
        const midi = 12 * (Number(octave) + 1) + STEPS[letter] + ACCIDENTALS[accidental];
        const last = notes[notes.length - 1];
        if (tied && last?.midi === midi) last.length += length;
        else notes.push({ at, length, midi, part: "lead" });
      }
      tied = tie === "~";
      at += length;
    }
    const expected = index === 0 && pickup > 0 ? pickup : tune.meter;
    if (Math.abs(at - start - expected) > 1e-6) {
      throw new Error(`${tune.id}: bar ${index + 1} has ${at - start} beats, not ${expected}`);
    }
  });
  if (!tune.swing) return notes;
  return notes.map((note) => {
    const from = swingAt(note.at);
    return { ...note, at: from, length: swingAt(note.at + note.length) - from };
  });
};

export interface PlacedChord extends Chord {
  at: number;
  length: number;
}

export const parseChords = (tune: Tune): PlacedChord[] => {
  const pickup = tune.pickup ?? 0;
  return bars(tune.chords).flatMap((symbols, bar) =>
    symbols.map((symbol, i) => ({
      ...parseChord(symbol),
      at: pickup + bar * tune.meter + (i * tune.meter) / symbols.length,
      length: tune.meter / symbols.length,
    })),
  );
};

/** Quarter notes of claps relative to the start of the tune. */
export const parseClaps = (tune: Tune, barCount: number): number[] => {
  const { claps, meter, pickup = 0 } = tune;
  if (!claps) return [];
  const step = meter / claps.length;
  return Array.from({ length: barCount }, (_, bar) =>
    [...claps].flatMap((mark, i) => (mark === "x" ? [pickup + bar * meter + i * step] : [])),
  ).flat();
};
