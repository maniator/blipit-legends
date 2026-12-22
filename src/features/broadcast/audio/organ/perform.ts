import { indexFrom, unitFrom } from "../variety";
import type { Performance } from "./arrange";
import type { Note } from "./score";

/** A note as a person would play it; `level` is relative to its part's usual loudness. */
export interface PlayedNote extends Note {
  level: number;
}

/** What the organist's hands and feet do beyond the written notes. All times are in seconds. */
export interface Interpretation {
  notes: PlayedNote[];
  /** The swell pedal: loudness reached at each moment. */
  swell: { at: number; gain: number }[];
  /** The rotary speaker's switch. */
  rotor: { at: number; fast: boolean }[];
}

export interface InterpretOptions {
  /** Same seed, same playing. */
  seed: string;
  /** Loud, showy numbers start with the rotor already fast. */
  bright: boolean;
}

/** Seconds two notes of a phrase overlap when the finger holds on. */
const LEGATO = 0.045;
/** Notes closer together than this belong to one phrase. */
const JOINED = 0.02;
const LONG = 0.75;
const GRACE = 0.05;
const RUN_STEP = 0.022;
const RUN_NOTES = 8;
const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
const PHRASES = 4;

/** Nearest chord tones under the melody, no closer than a minor third. */
const below = (note: Note, chord: readonly Note[], count: number): number[] => {
  const classes = new Set(chord.map(({ midi }) => midi % 12));
  const found: number[] = [];
  for (let midi = note.midi - 3; midi > note.midi - 13 && found.length < count; midi--) {
    if (classes.has(((midi % 12) + 12) % 12)) found.push(midi);
  }
  return found;
};

/** The chord sounding at a moment, or the last one struck before it. */
const chordAt = (chords: readonly Note[], at: number): Note[] => {
  let latest = -1;
  for (const note of chords) if (note.at <= at + 0.02 && note.at > latest) latest = note.at;
  return chords.filter((note) => Math.abs(note.at - latest) < 0.001);
};

/**
 * Turns an arrangement into a performance: phrases breathe with the swell pedal, fingers overlap,
 * chords spread, long notes gain harmony and a spinning speaker. Organ keys have no touch, so
 * nothing here pretends to strike one harder than another.
 */
export const interpret = (
  { notes, body, duration }: Pick<Performance, "notes" | "body" | "duration">,
  { seed, bright }: InterpretOptions,
): Interpretation => {
  const lead = notes.filter(({ part }) => part === "lead");
  const chords = notes.filter(({ part }) => part === "chord");
  const chance = (what: string, share: number): boolean => unitFrom(`${seed}|${what}`) < share;
  const drift = (what: string, most: number): number => unitFrom(`${seed}|${what}`) * most;
  const limit = duration - 0.02;
  const played: PlayedNote[] = [];
  const add = (note: Note, level = 1): void => {
    const length = Math.min(note.length, limit - note.at);
    if (length > 0.02) played.push({ ...note, length, level });
  };

  notes.forEach((note, i) => {
    if (note.part === "bass") add({ ...note, at: note.at + drift(`b${i}`, 0.006) });
    if (note.part === "chord") add({ ...note, at: note.at + 0.004 + drift(`c${i}`, 0.014) });
  });

  const last = lead[lead.length - 1];
  lead.forEach((note, i) => {
    const next = lead[i + 1];
    const late = 0.004 + drift(`l${i}`, 0.013);
    const joined = next && next.at - (note.at + note.length) < JOINED && next.midi !== note.midi;
    let at = note.at + late;
    const end = note.at + note.length + (joined ? LEGATO : 0);
    const leap = i > 0 ? Math.abs(note.midi - lead[i - 1].midi) : 0;
    const held = note.length >= LONG;
    if (held && leap >= 3 && chance(`g${i}`, 0.4)) {
      add({ ...note, at, length: GRACE + 0.02, midi: note.midi - 1 }, 0.8);
      at += GRACE;
    }
    add({ ...note, at, length: end - at });

    const closing = note.at >= body * (1 - 1 / PHRASES);
    if (note.length >= 0.28 && (closing || held || chance(`h${i}`, 0.35))) {
      below(note, chordAt(chords, note.at), closing ? 2 : 1).forEach((midi, k) =>
        add({ ...note, at: at + 0.003 + drift(`v${i}${k}`, 0.01), length: end - at, midi }, 0.5),
      );
    }

    // A held note leaves the right hand time to answer itself.
    if (note.length >= 1.05 && note !== last && next && next.at - note.at < note.length + 0.2) {
      const chord = chordAt(chords, note.at + note.length / 2).map(({ midi }) => midi + 12);
      const step = note.length / 6;
      const up = chance(`f${i}`, 0.5);
      const order = up ? chord : [...chord].reverse();
      order.slice(0, 3).forEach((midi, k) => {
        add({ at: note.at + step * (3 + k), length: step * 0.9, midi, part: "chord" }, 1.5);
      });
    }
  });

  // One palm run up the keys into the ending, where there is room for it.
  if (last && last.length >= LONG && last.at > 2 && (bright || chance("run", 0.5))) {
    let midi = last.midi - 1;
    for (let k = 0; k < RUN_NOTES; midi--) {
      if (!WHITE.has(((midi % 12) + 12) % 12)) continue;
      k += 1;
      const at = last.at - k * RUN_STEP;
      add({ at, length: 0.035, midi, part: "lead" }, 0.55);
    }
  }

  const swell: Interpretation["swell"] = [];
  const floor = 0.68 + 0.08 * indexFrom(`${seed}|swell`, 2);
  for (let phrase = 0; phrase < PHRASES; phrase++) {
    const from = (body * phrase) / PHRASES;
    const lift = phrase / (PHRASES - 1);
    swell.push({ at: from, gain: floor + 0.12 * lift });
    swell.push({ at: from + (body / PHRASES) * 0.7, gain: 0.9 + 0.2 * lift });
  }
  if (duration > body + 0.5) swell.push({ at: duration - 0.4, gain: 1.15 });

  const rotor: Interpretation["rotor"] = [{ at: 0, fast: bright }];
  const finale = last ? Math.max(0, last.at - 0.6) : 0;
  lead.forEach((note) => {
    if (note.length < LONG * 1.5 || note.at < 0.3) return;
    rotor.push({ at: note.at + 0.12, fast: true });
    const end = note.at + note.length;
    if (!bright && end < finale) rotor.push({ at: end, fast: false });
  });
  if (last) rotor.push({ at: finale, fast: true });

  return {
    notes: played.sort((a, b) => a.at - b.at),
    swell,
    rotor: rotor.sort((a, b) => a.at - b.at),
  };
};
