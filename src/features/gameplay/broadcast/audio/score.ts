import { fnv1a } from "@storage/hash";

import { type Chart, harmony, repertoire, type Song } from "./repertoire";

export interface Selection {
  key: string;
  park: string;
  song: Song;
}

export interface OrganNote {
  manual: "upper" | "lower" | "pedal";
  pitch: number;
  at: number;
  duration: number;
  strength: number;
}

export interface Response {
  kind: "clap" | "cheer";
  at: number;
}

export interface Performance {
  song: Song;
  version: number;
  voice: ReturnType<typeof parkVoice>;
  seconds: number;
  notes: OrganNote[];
  responses: Response[];
}

interface Arrangement extends Omit<Selection, "key"> {
  version: number;
  scale?: number;
}

const hash = (id: string) => parseInt(fnv1a(id), 16);

/** Home identity survives pitching changes, road opponents and save restores.
 * The score never advances the simulator's seeded random number stream. */
export function parkVoice(park: string) {
  const id = hash(park);
  return {
    transpose: [-3, -2, 0, 2, 3][id % 5],
    brightness: 0.78 + ((id >>> 4) % 23) * 0.021,
    swing: 0.52 + ((id >>> 10) % 16) * 0.008,
    rotor: 4.7 + ((id >>> 16) % 21) * 0.08,
  };
}

const pitches: Record<string, number> = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71 };

function midi(note: string) {
  const letter = note[0].toUpperCase();
  const octave = letter === note[0] ? 0 : 12;
  return pitches[letter] + octave + (note[1] === "#" ? 1 : note[1] === "b" ? -1 : 0);
}

// Eighth-note lengths in seconds. The stretch has its own waltz tempo.
const step: Record<Song, number> = {
  stretch: 0.201,
  break: 0.22,
  opening: 0.198,
  entrance: 0.198,
  strikeout: 0.173,
  run: 0.188,
  homer: 0.193,
  victory: 0.212,
  closing: 0.238,
  defense: 0.181,
  tension: 0.155,
};

export function arrange({ song, park, version, scale = 1 }: Arrangement): Performance {
  const chart: Chart = repertoire[song][version];
  const voice = parkVoice(park);
  const key = voice.transpose + [0, 3, -2, 2, 0, 4][version % 6];
  const waltz = song === "stretch";
  const feel = version % 4;
  const swing = waltz || feel === 2 ? 0 : voice.swing * 2 - 1;
  const pulse = (step[song] + (waltz ? 0 : (version % 5) * 0.005)) * scale;
  const notes: OrganNote[] = [];
  const responses: Response[] = [];
  let barStart = 0;
  for (const [chord, line] of chart) {
    const tokens = line.split(" ");
    const beat = (i: number) => pulse * (barStart + i + (i % 2) * swing);
    const keys = harmony[chord];
    const add = (
      manual: OrganNote["manual"],
      pitch: number,
      at: number,
      length: number,
      strength: number,
    ) => {
      notes.push({ manual, pitch: pitch + key, at: beat(at), duration: length * pulse, strength });
    };
    if (keys.length) {
      const [root, ...triad] = keys;
      const half = tokens.length / 2;
      const quiet = song === "tension" || song === "closing";
      add("pedal", root, 0, quiet ? 2.9 : 1.7, 1);
      if (!quiet && !waltz) add("pedal", root + (feel === 1 ? 12 : 7), half, 1.56, 0.86);
      const accents = waltz
        ? [2, 4]
        : quiet
          ? [0]
          : [
              [2, 6],
              [1, 3, 6],
              [0, 3, 5],
              [2, 5],
            ][feel];
      for (const i of accents) {
        if (i >= tokens.length) continue;
        for (const p of triad)
          add(
            "lower",
            p,
            i,
            quiet ? 3.3 : Math.min(waltz ? 1.22 : 0.92, tokens.length - i - 0.3),
            0.94,
          );
      }
    }
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token === "." || token === "-") continue;
      if (token === "!" || token === "*") {
        responses.push({ kind: token === "!" ? "clap" : "cheer", at: beat(i) });
        continue;
      }
      let end = i + 1;
      while (tokens[end] === "-") end++;
      const gap = end === i + 1 ? 0.16 : 0.06;
      const duration = (beat(end) - beat(i)) / pulse - gap;
      const strength = song === "tension" ? 0.45 + i * 0.08 : i % 2 ? 0.91 : 1;
      add("upper", midi(token), i, duration, strength);
    }
    barStart += tokens.length;
  }
  return { song, version, voice, notes, responses, seconds: barStart * pulse };
}

/** Echo the last three notes of the preceding bar softly on the lower
 * manual. Preserve the park's key and the rest of this four-bar chart. */
export function instrumentalReply(piece: Performance, at: number): Performance {
  const seconds = piece.seconds / 4;
  const notes = piece.notes
    .filter((note) => note.manual === "upper" && note.at < at)
    .slice(-3)
    .reverse()
    .map(({ pitch }, i) => ({
      manual: "lower" as const,
      pitch,
      at: ([0, 2, 5][i] * seconds) / 8,
      duration: ((i === 2 ? 1.7 : 1.1) * seconds) / 8,
      strength: 0.82,
    }));
  return { ...piece, notes, seconds, responses: [] };
}

/** Rotate each family independently. Multiple animation frames, seeks and
 * mute changes within one cue share the same score without consuming a turn. */
export class OrganBook {
  private next = new Map<Song, number>();
  private previous?: Selection;
  private piece?: Performance;

  choose(selection: Selection): Performance {
    const { song, park, key } = selection;
    if (this.previous?.park !== park) this.next.clear();
    else if (this.previous.key === key && this.previous.song === song && this.piece)
      return this.piece;
    const version = (this.next.get(song) ?? hash(park + song)) % repertoire[song].length;
    this.next.set(song, version + 1);
    this.previous = selection;
    this.piece = arrange({ song, park, version });
    return this.piece;
  }
}
