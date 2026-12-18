import { innings } from "./inningTunes";

/** Each part has one eighth-note token per step. Capitals start at middle C.
 * Lowercase notes are one octave higher. A dash holds and a dot rests.
 * A ! marks a clap and * a crowd cheer. No keys sound during those answers. */
export const harmony = {
  // Pedal, then the lower manual (compact two- or three-note voicings).
  C: [48, 55, 60, 64],
  C6: [48, 57, 60, 64],
  C7: [48, 58, 60, 64],
  F: [41, 57, 60, 65],
  F7: [41, 57, 60, 63],
  Fm: [41, 56, 60, 65],
  G: [43, 55, 59, 62],
  G7: [43, 59, 62, 65],
  Gsus: [43, 55, 60, 62],
  D7: [38, 54, 57, 60],
  Dm: [38, 53, 57, 60],
  Am: [45, 57, 60, 64],
  A7: [45, 55, 61, 64],
  Em: [40, 55, 59, 64],
  E7: [40, 56, 59, 62],
  Bb: [46, 58, 62, 65],
  Eb: [39, 55, 58, 63],
  Ab: [44, 56, 60, 63],
  stop: [],
} as const;

export type Bar = readonly [chord: keyof typeof harmony, melody: string];
export type Chart = readonly Bar[];

const turns = (bars: Bar[]): Chart[] => bars.map((bar) => [bar]);

// Original one-bar entrances. Let rests and short pickups separate the calls.
const entrance = turns([
  ["C6", "E G A c - A G -"],
  ["G7", "D . F G B A G -"],
  ["C", "G - E G c . c -"],
  ["F", "A c - A G F . F"],
  ["C7", "G Bb c . G E C -"],
  ["C6", "C E . A - G E -"],
  ["F", ". F A c d - c -"],
  ["G", "B d - B A G D -"],
  ["C", "C D Eb E G - c -"],
  ["C7", "e c Bb G - E . C"],
  ["F7", "F A c . eb d c -"],
  ["C6", "A - c A G . E C"],
  ["G7", "G D G A B d - ."],
  ["G", ". B d B . G G -"],
  ["C", "c . G E C . E G"],
  ["F", "c d c - A . F -"],
  ["C6", "E . A G E C - -"],
  ["G7", "F E D . G B d -"],
  ["Bb", "D F - Bb c Bb . F"],
  ["C7", ". E G Bb - c e -"],
  ["Am", "A E A B c . e -"],
  ["D7", "D A c A F# E D -"],
  ["C", "G c G c e d c -"],
  ["F", "F . G A . c A F"],
]);

// The first eight bars of the refrain from the 1908 sheet, down a whole step.
// See docs/broadcast-organ.md for the source. The accompaniment is original.
const stretch: Chart = [
  ["C", "C - - - c -"],
  ["C", "A - G - E -"],
  ["G7", "G - - - - -"],
  ["G7", "D - - - - -"],
  ["C", "C - - - c -"],
  ["C", "A - G - E -"],
  ["G", "G - - - - -"],
  ["C", "G - - - . ."],
];

export const repertoire = {
  entrance,
  break: innings,
  stretch: [stretch],
  opening: [
    [
      ["C", "C - E G c - e -"],
      ["F", "f - e d c - A -"],
      ["G7", "B d f d . B G -"],
      ["C6", "E G A G c - - -"],
    ],
    [
      ["C6", "G c . e d c A G"],
      ["D7", "F# - A c d - A -"],
      ["G7", "B . d B G . F D"],
      ["C", "E G c e g - - -"],
    ],
  ],
  run: turns([
    ["C6", "G A c e g - - ."],
    ["F", "A c f - f - c -"],
    ["C", "E G c . e g - -"],
    ["C7", "Bb c e G c - - -"],
  ]),
  homer: [
    [
      ["C7", "G . c e g - g -"],
      ["F", "f e d c f - - -"],
    ],
    [
      ["F", "F A c f - c A c"],
      ["C", "e - g e c - - -"],
    ],
    [
      ["G7", "D . G B d f - d"],
      ["C6", "e d c G c - - -"],
    ],
    [
      ["C", "C E G c e g - -"],
      ["C6", "e d c . c - - -"],
    ],
  ],
  victory: [
    [
      ["C", "C G c - e g - -"],
      ["F", "f . f e d c - A"],
      ["G", "d B d - g - f d"],
      ["C6", "e g e c c - - -"],
    ],
    [
      ["C", "c - c G e - e c"],
      ["F", "f e d c A - c -"],
      ["G7", "G B d . f d B G"],
      ["C", "c e g - c - - -"],
    ],
  ],
  closing: [
    [
      ["Am", "e - - d c - A -"],
      ["Dm", "A - G F D - - ."],
      ["G7", "D - F A G - D -"],
      ["C", "E - D - C - - -"],
    ],
    [
      ["F", "c - A - F - - ."],
      ["Fm", "Ab - G F C - - ."],
      ["C", "G - E - D E D -"],
      ["C6", "C - - - . . . ."],
    ],
  ],
  strikeout: turns([
    ["G7", "d B G F D -"],
    ["C7", "e eb c G . C"],
    ["C", "c . G E C -"],
    ["F7", "eb c A F . F"],
    ["C6", "G A G E . C"],
    ["G", "B d B G D -"],
  ]),
  defense: turns([
    ["G7", "D - B G . B G -"],
    ["C", "E G . E G . c -"],
    ["F", "A c . A c f - -"],
  ]),
  tension: turns([
    ["Gsus", "G . G Ab - ."],
    ["Dm", "D . F G - ."],
    ["G7", "D - F# G - ."],
    ["Am", "E . A Bb - ."],
    ["E7", "E . G# B - ."],
  ]),
} satisfies Record<string, readonly Chart[]>;

export type Song = keyof typeof repertoire;
