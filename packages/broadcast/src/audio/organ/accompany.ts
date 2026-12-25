import type { Accompaniment, Note, PlacedChord } from "./score";

const BASS_FLOOR = 36; // C2
const CHORD_CENTER = 55; // G3

/** Lowest note of the chord at or above the pedal range. */
const bassNote = (pitchClass: number): number => BASS_FLOOR + (pitchClass % 12);

/** Close voicing near the middle of the lower manual, so chords move smoothly. */
export const voiceChord = (chord: PlacedChord): number[] =>
  chord.intervals.map((interval) => {
    const pitchClass = (chord.root + interval) % 12;
    const below = CHORD_CENTER - 6;
    return below + ((pitchClass - (below % 12) + 12) % 12);
  });

const stab = (chord: PlacedChord, at: number, length: number): Note[] =>
  voiceChord(chord).map((midi) => ({ at, length, midi, part: "chord" as const }));

const pedal = (chord: PlacedChord, at: number, length: number, fifth = false): Note => {
  const root = bassNote(chord.root);
  const above = bassNote((chord.root + 7) % 12);
  return { at, length, midi: fifth ? above : root, part: "bass" };
};

/** Next step of a walking line that starts on the chord's root. */
const step = (chord: PlacedChord, beat: number): number => {
  const [, third, fifth] = chord.intervals;
  return bassNote(chord.root) + [0, third, fifth, fifth + 2][beat % 4];
};

const beats = (chord: PlacedChord): number[] =>
  Array.from({ length: Math.max(1, Math.round(chord.length)) }, (_, i) => chord.at + i);

const STYLES: Record<Accompaniment, (chord: PlacedChord, meter: number) => Note[]> = {
  none: () => [],
  /** Bass on the strong beats, short chords on the weak ones. */
  march: (chord) =>
    beats(chord).flatMap((at, i) =>
      i % 2 === 0 ? [pedal(chord, at, 0.6, i % 4 === 2)] : stab(chord, at, 0.35),
    ),
  waltz: (chord, meter) =>
    beats(chord).flatMap((at) => {
      const beat = Math.round(at) % meter;
      return beat === Math.round(chord.at) % meter ? [pedal(chord, at, 0.8)] : stab(chord, at, 0.4);
    }),
  /** Off-beat eighth chords over a walking bass: root, third, fifth, sixth. */
  stride: (chord) =>
    beats(chord).flatMap((at, i) => [
      { at, length: 0.85, midi: step(chord, i), part: "bass" as const },
      ...stab(chord, at + 2 / 3, 0.25),
    ]),
  /** 6/8: two dotted beats of bass, chord. */
  jig: (chord) =>
    Array.from({ length: Math.max(1, Math.round(chord.length / 1.5)) }, (_, i) => {
      const at = chord.at + i * 1.5;
      return [pedal(chord, at, 0.6, i % 2 === 1), ...stab(chord, at + 1, 0.35)];
    }).flat(),
  sustain: (chord) => [
    pedal(chord, chord.at, chord.length * 0.95),
    ...stab(chord, chord.at, chord.length * 0.95),
  ],
  pulse: (chord) => beats(chord).flatMap((at) => [pedal(chord, at, 0.3), ...stab(chord, at, 0.3)]),
};

export const accompany = (
  style: Accompaniment,
  chords: readonly PlacedChord[],
  meter: number,
): Note[] => chords.flatMap((chord) => STYLES[style](chord, meter));
