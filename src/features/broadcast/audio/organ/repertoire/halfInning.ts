import { tunesFor } from "./define";

/** Longer, brighter numbers while the teams change sides. */
export const HALF_INNING = tunesFor("half_inning", [
  {
    id: "hi_daisy",
    title: "Daisy Bell",
    source: "Harry Dacre, 1892",
    bpm: 184,
    meter: 3,
    key: "C",
    accompaniment: "waltz",
    melody:
      "h.G5 | h.E5 | h.C5 | h.G4 | qA4 qB4 qC5 | hA4 qC5 | h.G4~ | h.G4 | h.D5 | h.G5 | h.E5 | h.C5 | qA4 qB4 qC5 | hD5 qE5 | h.D5~ | hD5 qE5 | qF5 qE5 qD5 | hG5 qE5 | qD5 hC5 | hr qD5 | hE5 qC5 | hA4 qC5 | qA4 hG4 | hr qG4 | hC5 qE5 | hD5 qG4 | hC5 qE5 | qD5 qE5 qF5 | qG5 qE5 qC5 | hD5 qG4 | h.C5~ | hC5 qr",
    chords:
      "C | C | C | C | F | F | C | C | G7 | G7 | C | C | D7 | D7 | G7 | G7 | G7 | C | C | G7 | C | F | C | C | C | G7 | C | G7 | C | G7 | C | C",
  },
  {
    id: "hi_entertainer",
    title: "The Entertainer",
    source: "Scott Joplin, 1902",
    bpm: 76,
    meter: 2,
    pickup: 0.5,
    key: "C",
    accompaniment: "march",
    melody:
      "sD5 sD#5 | sE5 eC6 sE5 eC6 sE5 sC6~ | qC6 sr sC6 sD6 sD#6 | sE6 sC6 sD6 eE6 sB5 eD6 | q.C6 sD5 sD#5 | sE5 eC6 sE5 eC6 sE5 sC6~ | qC6 er sA5 sG5 | sF#5 sA5 sC6 eE6 sD6 sC6 sA5 | q.D6 sD5 sD#5 | sE5 eC6 sE5 eC6 sE5 sC6~ | qC6 sr sC6 sD6 sD#6 | sE6 sC6 sD6 eE6 sB5 eD6 | qC6 er sC6 sD6 | sE6 sC6 sD6 eE6 sC6 sD6 sC6 | sE6 sC6 sD6 eE6 sC6 sD6 sC6 | sE6 sC6 sD6 eE6 sB5 eD6 | hC6",
    chords: "C | F | C G7 | C | C | F | D7 | G7 | C | F | C G7 | C | C | Am | C G7 | C",
  },
  {
    id: "hi_yankee",
    title: "Yankee Doodle",
    source: "Traditional, 1750s",
    bpm: 184,
    meter: 4,
    key: "C",
    accompaniment: "march",
    melody:
      "qC5 qC5 qD5 qE5 | qC5 qE5 qD5 qG4 | qC5 qC5 qD5 qE5 | hC5 hB4 | qC5 qC5 qD5 qE5 | qF5 qE5 qD5 qC5 | qB4 qG4 qA4 qB4 | hC5 hC5 | q.A4 eB4 qA4 qG4 | qA4 qB4 hC5 | q.G4 eA4 qG4 qF4 | hE4 hG4 | q.A4 eB4 qA4 qG4 | qA4 qB4 qC5 qA4 | qG4 qC5 qB4 qD5 | hC5 hC5",
    chords: "C | C G7 | C | C G7 | C | F | G7 | C | F | F | C | C | F | F | C G7 | C",
  },
  {
    id: "hi_cucaracha",
    title: "La Cucaracha",
    source: "Traditional Mexican",
    bpm: 176,
    meter: 4,
    pickup: 1.5,
    key: "F",
    accompaniment: "march",
    melody:
      "eC4 eC4 eC4 | q.F4 qA4 eC4 eC4 eC4 | q.F4 hA4 er | eF4 eF4 eE4 eE4 eD4 eD4 qC4 | hr er eC4 eC4 eC4 | q.E4 qG4 eC4 eC4 eC4 | q.E4 hG4 er | eC5 eD5 eC5 eBb4 eA4 eG4 qF4 | hF4 hr",
    chords: "F | F | F C7 | C7 | C7 | C7 | C7 F | F",
  },
  {
    id: "hi_toreador",
    title: "Toreador Song",
    source: "Georges Bizet, 1875",
    bpm: 116,
    meter: 4,
    key: "F",
    accompaniment: "march",
    melody:
      "qC5 e.D5 sC5 qA4 qA4 | e.A4 sG4 e.A4 sBb4 hA4 | qBb4 e.G4 sC5 hA4 | qF4 e.D4 sG4 hC4 | qC5 e.D5 sC5 qA4 qA4 | e.A4 sG4 e.A4 sBb4 hA4 | qBb4 e.G4 sC5 hA4 | qG4 qE4 hF4",
    chords: "F | F | C7 F | G7 C | F | F | C7 F | C7 F",
  },
  {
    id: "hi_popvendor",
    title: "Popcorn Parade",
    bpm: 138,
    meter: 4,
    key: "G",
    accompaniment: "march",
    melody:
      "eD5 eD5 eB4 eD5 qG5 qD5 | eE5 eE5 eC5 eE5 hG5 | eF#5 eF#5 eD5 eF#5 qA5 qF#5 | qG5 eF#5 eE5 hD5 | eD5 eD5 eB4 eD5 qG5 qB5 | eA5 eG5 eE5 eC5 hE5 | eD5 eC5 eB4 eA4 qD5 qF#5 | hG5 hr | qE5 qG5 qC5 eE5 eG5 | qD5 qG5 hB4 | qC5 qE5 qA4 eC5 eE5 | qD5 eC5 eB4 hA4 | qE5 qG5 qC5 eE5 eG5 | qD5 qG5 qB4 eD5 eB4 | eA4 eB4 eC5 eD5 eE5 eF#5 eA5 eF#5 | hG5 hG5",
    chords: "G | C | D7 | G | G | C | G D7 | G | C | G | Am | D7 | C | G | D7 | G",
  },
  {
    id: "hi_bleacher",
    title: "Bleacher Bounce",
    bpm: 152,
    meter: 4,
    key: "C",
    swing: true,
    accompaniment: "stride",
    melody:
      "eG4 eC5 eE5 eC5 qG5 qE5 | eD5 eE5 eD5 eC5 hA4 | eF4 eA4 eC5 eA4 qF5 qD5 | eB4 eC5 eD5 eB4 hG4 | eG4 eC5 eE5 eC5 qG5 qE5 | eF5 eE5 eD5 eC5 hA5 | eG5 eE5 eC5 eE5 eD5 eC5 eB4 eD5 | qC5 qG4 hC5 | qA5 eF5 eA5 qG5 qF5 | qG5 eE5 eG5 hC5 | qF5 eD5 eF5 qE5 qD5 | qE5 eC5 eD5 hE5 | qA5 eF5 eA5 qC6 qA5 | qG5 eE5 eC5 qE5 qA4 | eD5 eF5 eA5 eF5 eG5 eF5 eD5 eB4 | qC5 qE5 hC5",
    chords: "C | Am D7 | F | G7 | C | F | C G7 | C | F | C | G7 | C | F | C A7 | Dm G7 | C",
  },
  {
    id: "hi_groundskeeper",
    title: "The Groundskeeper's Waltz",
    bpm: 176,
    meter: 3,
    key: "F",
    accompaniment: "waltz",
    melody:
      "qC5 qF5 qA5 | hG5 qF5 | qD5 qF5 qA5 | hG5 qE5 | qC5 qE5 qG5 | hBb5 qG5 | qA5 qG5 qF5 | h.C5 | qC5 qF5 qA5 | hC6 qA5 | qBb5 qA5 qG5 | hF5 qD5 | qC5 qA5 qF5 | qG5 qE5 qC5 | h.F5~ | hF5 qr",
    chords: "F | F | Bb | C7 | C7 | C7 | F | F | F | F7 | Bb | Bb | F | C7 | F | F",
  },
  {
    id: "hi_midway",
    title: "Midway Galop",
    bpm: 132,
    meter: 2,
    key: "D",
    accompaniment: "march",
    melody:
      "eA4 sA4 sB4 eA4 eF#4 | eD5 eA4 qF#4 | eB4 sB4 sC#5 eD5 eB4 | eE5 eC#5 qA4 | eA4 sA4 sB4 eA4 eF#4 | eD5 eF#5 qA5 | eG5 eE5 eC#5 eE5 | qD5 qr | eF#5 sF#5 sG5 eF#5 eD5 | eB4 eD5 qF#5 | eE5 sE5 sF#5 eE5 eC#5 | eA4 eC#5 qE5 | eG5 sG5 sA5 eG5 eE5 | eF#5 eD5 qB4 | eA4 eC#5 eE5 eG5 | qF#5 qD5",
    chords: "D | D | G | A7 | D | D | A7 | D | Bm | Bm | A7 | A7 | G | D | A7 | D",
  },
  {
    id: "hi_foulpole",
    title: "Fair Pole Boogie",
    bpm: 160,
    meter: 4,
    key: "F",
    swing: true,
    accompaniment: "stride",
    melody:
      "eF4 eA4 eC5 eD5 eEb5 eD5 eC5 eA4 | eF4 eA4 eC5 eD5 hF5 | eBb4 eD5 eF5 eG5 eAb5 eG5 eF5 eD5 | eC5 eA4 eG4 eAb4 hA4 | qG5 eE5 eC5 qBb4 eC5 eE5 | qF5 eD5 eBb4 qAb4 eBb4 eD5 | eC5 eA4 eC5 eD5 eC5 eAb4 eA4 eF4 | eG4 eBb4 eD5 eE5 hF5",
    chords: "F7 | F7 | Bb7 | F7 | C7 | Bb7 | F7 | C7 F",
  },
  {
    id: "hi_raincheck",
    title: "Rain Check Rag",
    bpm: 92,
    meter: 2,
    key: "G",
    accompaniment: "march",
    melody:
      "sD5 sB4 sG4 sB4 sD5 eG5 sD5 | sE5 sC5 sG4 sC5 qE5 | sF#5 sD5 sA4 sD5 sF#5 eA5 sF#5 | sG5 sF#5 sE5 sD5 qB4 | sD5 sB4 sG4 sB4 sD5 eG5 sB5 | sA5 sG5 sE5 sC5 qE5 | sD5 sB4 sG4 sB4 sA4 sC5 sF#4 sA4 | eG4 eD5 qG5",
    chords: "G | C | D7 | G | G | Am | G D7 | G",
  },
  {
    id: "hi_ivy",
    title: "Ivy on the Wall",
    bpm: 120,
    meter: 4,
    key: "Eb",
    accompaniment: "march",
    melody:
      "hBb4 qEb5 qG5 | q.F5 eEb5 hC5 | hAb4 qC5 qEb5 | q.D5 eC5 hBb4 | hBb4 qEb5 qG5 | qBb5 qAb5 hF5 | qEb5 qG5 qF5 qD5 | hEb5 hr | hC5 qEb5 qAb5 | q.G5 eF5 hEb5 | hD5 qF5 qBb5 | q.Ab5 eG5 hF5 | hEb5 qG5 qBb5 | qAb5 qF5 hC5 | qBb4 qD5 qF5 qAb5 | hG5 hEb5",
    chords: "Eb | Ab | Ab | Bb7 | Eb | Fm | Eb Bb7 | Eb | Ab | Eb | Bb7 | Bb7 | Eb | Fm | Bb7 | Eb",
  },
  {
    id: "hi_mountain_road",
    title: "She'll Be Coming 'Round the Mountain",
    source: "Traditional American",
    bpm: 176,
    meter: 4,
    pickup: 1,
    key: "C",
    accompaniment: "march",
    melody:
      "eG4 eA4 | qC5 qC5 qC5 qC5 | qA4 qG4 qE4 qG4 | wC5 | hr qr eC5 eD5 | qE5 qE5 qE5 qE5 | qG5 qE5 qD5 qC5 | wD5 | hr hr",
    chords: "C | C | C | C | C | D7 | G7 | G7",
  },
]);
