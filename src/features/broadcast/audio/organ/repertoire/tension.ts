import { tunesFor } from "./define";

/** Unsettled, rising vamps for big counts and late innings. */
export const TENSION = tunesFor("tension", [
  {
    id: "te_mountain",
    title: "In the Hall of the Mountain King",
    source: "Edvard Grieg, 1875",
    bpm: 100,
    meter: 4,
    key: "Am",
    accompaniment: "march",
    phrase: 2,
    melody:
      "eA3 eB3 eC4 eD4 eE4 eC4 qE4 | eD#4 eB3 qD#4 eD4 eA#3 qD4 | eA3 eB3 eC4 eD4 eE4 eC4 eE4 eA4 | eG4 eE4 eC4 eE4 hG4",
    chords: "Am | B Bb | Am | C",
  },
  {
    id: "te_footsteps",
    title: "Footsteps in the Tunnel",
    bpm: 92,
    meter: 4,
    key: "Dm",
    accompaniment: "none",
    phrase: 2,
    melody:
      "eD3 er eD3 er eF3 er eD3 er | eD3 er eD3 er eAb3 er eG3 er | eD4 er eD4 er eF4 er eD4 er | eG#4 er eG#4 er hA4",
    chords: "Dm | Dm | Dm | A7",
  },
  {
    id: "te_tightrope",
    title: "Tightrope",
    bpm: 108,
    meter: 4,
    key: "Em",
    accompaniment: "sustain",
    phrase: 2,
    melody:
      "eB4 eC5 eB4 eA#4 eB4 eC5 eB4 eA#4 | eC5 eC#5 eC5 eB4 eC5 eC#5 eC5 eB4 | eC#5 eD5 eC#5 eC5 eC#5 eD5 eC#5 eC5 | eD5 eD#5 eE5 eF5 hF#5",
    chords: "Em | Am | A7 | B7",
  },
  {
    id: "te_clock",
    title: "Two Outs on the Clock",
    bpm: 120,
    meter: 4,
    key: "Cm",
    accompaniment: "pulse",
    phrase: 2,
    melody:
      "eG4 er eG4 er eG4 er eAb4 er | eG4 er eG4 er eG4 er eF#4 er | eG4 er eG4 er eC5 er eB4 er | eC5 er eD5 er hEb5",
    chords: "Cm | Cm | Cm G7 | Ab",
  },
  {
    id: "te_fog",
    title: "Fog Over the Mound",
    bpm: 80,
    meter: 4,
    key: "Am",
    accompaniment: "sustain",
    phrase: 2,
    melody: "hE5 hD#5 | hD5 hC#5 | hC5 hB4 | wG#4",
    chords: "Am | G A7 | F E | E7",
  },
  {
    id: "te_drumroll",
    title: "Full-Count Shiver",
    bpm: 132,
    meter: 4,
    key: "F",
    accompaniment: "none",
    phrase: 2,
    melody:
      "sC4 sDb4 sC4 sDb4 sC4 sDb4 sC4 sDb4 hC4 | sF4 sGb4 sF4 sGb4 sF4 sGb4 sF4 sGb4 hF4 | sA4 sBb4 sA4 sBb4 sA4 sBb4 sA4 sBb4 hA4 | sC5 sDb5 sC5 sDb5 sC5 sDb5 sC5 sDb5 hC5",
    chords: "F | F | F | F",
  },
  {
    id: "te_circle",
    title: "Circling Buzzards",
    bpm: 116,
    meter: 3,
    key: "Dm",
    accompaniment: "waltz",
    phrase: 4,
    melody:
      "qA4 qBb4 qA4 | hF4 qD4 | qG4 qA4 qG4 | hE4 qC#4 | qF4 qG4 qA4 | hBb4 qG4 | hA4 qG#4 | h.A4",
    chords: "Dm | Dm | Gm | A7 | Dm | Gm | A7 | A7",
  },
]);
