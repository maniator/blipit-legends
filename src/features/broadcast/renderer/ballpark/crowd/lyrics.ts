import { STRETCH } from "@feat/broadcast/audio/organ/repertoire/ceremony";

/**
 * Mouth shapes for "Take Me Out to the Ball Game" (Norworth and Von Tilzer, 1908, public domain),
 * one per sung syllable, in time with the organ.
 */

/** The stretch tune, so bodies and mouths keep time with the organ. */
export const SONG = { bpm: STRETCH[0]!.bpm, meter: 3, bars: 32 } as const;
export const SONG_SECONDS = (SONG.bars * SONG.meter * 60) / SONG.bpm;

/** Seconds into the song of every clap: the second and third beats of each bar. */
export const SONG_CLAPS: readonly number[] = Array.from({ length: SONG.bars }, (_, bar) =>
  [1, 2].map((beat) => ((bar * SONG.meter + beat) * 60) / SONG.bpm),
).flat();

export interface MouthShape {
  /** How far the jaw drops, 0–1. */
  open: number;
  /** 0 is lips spread wide, as in "me"; 0.5 is relaxed; 1 is pursed, as in "root". */
  round: number;
}

/** Vowels by the shape they make: ah, aw, oh, oo, ee, eh, uh, er. */
const VOWELS: Record<string, MouthShape> = {
  a: { open: 1, round: 0.35 },
  w: { open: 0.85, round: 0.75 },
  o: { open: 0.65, round: 0.95 },
  u: { open: 0.32, round: 1 },
  i: { open: 0.3, round: 0 },
  e: { open: 0.6, round: 0.15 },
  h: { open: 0.5, round: 0.45 },
  r: { open: 0.38, round: 0.75 },
};

/**
 * Each syllable is its beats, its vowel, then `<` if the lips start together (b, m, p) and `>` if
 * they finish together. "out" and "crowd" glide from the first vowel to the second.
 */
const SCORE = `2e 1i< 1au 1u 1h 3w< 3e>
2e 1i< 1au 1e 1h 6au
1a< 1i< 1h> 1i< 1h< 1h 2a 1r 3a
2ai 1o 1e 1i 1ai 1e 1r< 1e 1a< 1e 1i<
2u 1u 1u 1w 1h 3o> 3i>
1i 1e 1o 1e 1i 1e 4e> 1w 1i
3h 3u 1i 1ai 1r 1au 1a 1h
3o 3w< 6e>`;

interface Syllable extends MouthShape {
  at: number;
  beats: number;
  to: MouthShape;
  startsShut: boolean;
  endsShut: boolean;
}

export const SYLLABLES: readonly Syllable[] = (() => {
  let at = 0;
  return SCORE.split(/\s+/).map((entry) => {
    const beats = Number(entry[0]);
    const [first, second = first] = entry.slice(1).replace(/[<>]/g, "");
    const syllable = {
      at,
      beats,
      ...VOWELS[first!]!,
      to: VOWELS[second!]!,
      startsShut: entry.includes("<"),
      endsShut: entry.includes(">"),
    };
    at += beats;
    return syllable;
  });
})();

const AT_REST: MouthShape = { open: 0, round: 0.5 };

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** The shape a singer's mouth makes at a moment in the song, counted in beats from its start. */
export const mouthAt = (beat: number): MouthShape => {
  if (beat < 0) return AT_REST;
  const i = SYLLABLES.findIndex((s) => beat < s.at + s.beats);
  const s = SYLLABLES[i];
  if (!s) return AT_REST;
  const t = beat - s.at;
  const left = s.beats - t;
  const glide = smooth((t / s.beats - 0.45) / 0.4);
  const open = s.open + (s.to.open - s.open) * glide;
  const round = s.round + (s.to.round - s.round) * glide;
  // Consonants nearly close the mouth between syllables; long notes relax before a breath.
  const attack = smooth(t / 0.22);
  const release = smooth(left / (s.beats > 2 ? 0.7 : 0.2));
  const low = s.startsShut ? 0 : 0.3;
  const end = s.endsShut || s.beats > 2 ? 0 : 0.3;
  const shut = Math.min(low + (1 - low) * attack, end + (1 - end) * release);
  const before = SYLLABLES[i - 1]?.to.round ?? 0.5;
  return { open: open * shut, round: before + (round - before) * smooth(t / 0.3) };
};
