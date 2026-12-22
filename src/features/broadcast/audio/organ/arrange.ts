import { accompany, voiceChord } from "./accompany";
import type { Note, PlacedChord, Tune } from "./score";
import { parseChord, parseChords, parseClaps, parseMelody } from "./score";

/** A tune worked out for one playing, in seconds from its start. */
export interface Performance {
  notes: Note[];
  claps: number[];
  shout: { at: number; kind: "hey" | "charge" } | null;
  /** Seconds of the tune as written, before any closing cadence. */
  body: number;
  /** Includes the ring of the last chord. */
  duration: number;
}

export interface ArrangeOptions {
  /** Longest it may last, including the release. */
  maxSeconds: number;
  /** Semitones from the written key. */
  transpose: number;
  /** Multiplies the written tempo. */
  tempo: number;
}

const RELEASE = 0.35;
/** Quarter notes of the closing dominant–tonic when a tune is cut at a phrase. */
const CADENCE = 4;
const DEFAULT_PHRASE = 4;
/** Longer slots get a second chorus a whole step up, as ballpark organists like to do. */
const REPEATABLE = new Set([
  "half_inning",
  "pregame",
  "postgame",
  "clap",
  "tension",
  "pitching_change",
]);
const MAX_CHORUSES = 6;

export const secondsPerBeat = (tune: Tune, tempo: number): number => 60 / (tune.bpm * tempo);

const chordNotes = (chord: PlacedChord): Note[] => [
  { at: chord.at, length: chord.length, midi: 36 + chord.root, part: "bass" },
  ...voiceChord(chord).map((midi) => ({
    at: chord.at,
    length: chord.length,
    midi,
    part: "chord" as const,
  })),
];

/** Dominant then a held tonic, with the tune's own tonic on top. */
const cadence = (tune: Tune, at: number): Note[] => {
  const tonic = parseChord(tune.key);
  const dominant = { root: (tonic.root + 7) % 12, intervals: [0, 4, 7, 10] };
  const top = 72 + (tonic.root > 6 ? tonic.root - 12 : tonic.root);
  return [
    ...chordNotes({ ...dominant, at, length: 0.8 }),
    { at, length: 0.8, midi: top - 1, part: "lead" },
    ...chordNotes({ ...tonic, at: at + 1, length: CADENCE - 1.5 }),
    { at: at + 1, length: CADENCE - 1.5, midi: top, part: "lead" },
  ];
};

const written = (tune: Tune) => {
  const chords = parseChords(tune);
  const last = chords[chords.length - 1];
  const beats = last.at + last.length;
  const barCount = Math.round((beats - (tune.pickup ?? 0)) / tune.meter);
  return {
    notes: [...parseMelody(tune), ...accompany(tune.accompaniment, chords, tune.meter)],
    claps: parseClaps(tune, barCount),
    beats,
    barCount,
  };
};

/** Shortest musically complete version, in seconds. */
export const shortestSeconds = (tune: Tune, tempo: number): number => {
  const { beats, barCount } = written(tune);
  const phrase = tune.phrase ?? DEFAULT_PHRASE;
  const cut = (tune.pickup ?? 0) + phrase * tune.meter + CADENCE;
  const shortest = barCount > phrase && !tune.shout ? Math.min(beats, cut) : beats;
  return shortest * secondsPerBeat(tune, tempo) + RELEASE;
};

/**
 * Fits a tune to the time available: whole choruses if there is room, otherwise it stops at a
 * phrase and closes with a cadence. Returns null when not even one phrase fits.
 */
export const arrange = (tune: Tune, options: ArrangeOptions): Performance | null => {
  const { maxSeconds, transpose, tempo } = options;
  const beat = secondsPerBeat(tune, tempo);
  const room = (maxSeconds - RELEASE) / beat + 1e-6;
  const { notes: chorus, claps: chorusClaps, beats, barCount } = written(tune);

  let notes: Note[] = [];
  let claps: number[] = [];
  let end = beats;
  let body = beats;
  if (beats <= room) {
    const again = beats - (tune.pickup ?? 0);
    const choruses =
      REPEATABLE.has(tune.piece) && !tune.brief
        ? Math.min(MAX_CHORUSES, 1 + Math.floor((room - beats) / again))
        : 1;
    for (let i = 0; i < choruses; i++) {
      const lift = tune.piece === "tension" ? i : Math.min(i, 2) * 2;
      notes.push(
        ...chorus
          // The pickup of a later chorus would sound over the end of the one before it.
          .filter((note) => i === 0 || note.at >= (tune.pickup ?? 0) - 1e-6)
          .map((note) => ({ ...note, at: note.at + i * again, midi: note.midi + lift })),
      );
      claps.push(...chorusClaps.map((at) => at + i * again));
    }
    end = beats + (choruses - 1) * again;
    body = end;
  } else {
    if (tune.shout) return null;
    const phrase = tune.phrase ?? DEFAULT_PHRASE;
    const barsThatFit = Math.floor((room - CADENCE - (tune.pickup ?? 0)) / tune.meter + 1e-6);
    const bars = Math.min(barCount - 1, Math.floor(barsThatFit / phrase) * phrase);
    if (bars < phrase) return null;
    const cut = (tune.pickup ?? 0) + bars * tune.meter;
    notes = chorus
      .filter((note) => note.at < cut - 1e-6)
      .map((note) => ({ ...note, length: Math.min(note.length, cut - note.at) }))
      .concat(cadence(tune, cut));
    claps = chorusClaps.filter((at) => at < cut - 1e-6);
    end = cut + CADENCE;
    body = cut;
  }

  return {
    notes: notes
      .map((note) => ({
        ...note,
        at: note.at * beat,
        length: note.length * beat,
        midi: note.midi + transpose,
      }))
      .sort((a, b) => a.at - b.at),
    claps: claps.map((at) => at * beat),
    shout: tune.shout ? { at: (end - 1) * beat, kind: tune.shout } : null,
    body: body * beat,
    duration: end * beat + RELEASE,
  };
};
