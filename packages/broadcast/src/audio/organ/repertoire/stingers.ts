import { tunesFor } from "./define";

/** A run comes home. */
export const RUN = tunesFor("run", [
  {
    id: "ru_weasel",
    title: "Pop Goes the Weasel",
    source: "Traditional, 1850s",
    bpm: 168,
    meter: 3,
    key: "C",
    accompaniment: "jig",
    melody: "qC5 eC5 qD5 eD5 | eE5 eG5 eE5 qC5 er | q.A5 qD5 eF5 | q.E5 q.C5",
    chords: "C G7 | C | F G7 | C",
  },
  {
    id: "ru_saints",
    title: "When the Saints Go Marching In",
    source: "Traditional",
    bpm: 176,
    meter: 4,
    key: "C",
    accompaniment: "march",
    melody:
      "qr qC4 qE4 qF4 | wG4 | qr qC4 qE4 qF4 | wG4 | qr qC4 qE4 qF4 | hG4 hE4 | hC4 hE4 | wD4 | qr qE4 qE4 qD4 | h.C4 qC4 | hE4 qG4 qG4 | wF4 | hr qE4 qF4 | hG4 hE4 | hC4 hD4 | wC4",
    chords: "C | C | C | C | C | C | C | G7 | C | C | C7 | F | F | C | C G7 | C",
  },
  {
    id: "ru_cancan",
    title: "Infernal Galop",
    source: "Jacques Offenbach, 1858",
    bpm: 144,
    meter: 2,
    key: "C",
    accompaniment: "march",
    melody:
      "hC5 | eD5 eF5 eE5 eD5 | qG5 qG5 | eG5 eA5 eE5 eF5 | qD5 qD5 | eD5 eF5 eE5 eD5 | eC5 eC6 eB5 eA5 | eG5 eF5 eE5 eD5 | qC5 qr",
    chords: "C | G7 | C | C | G7 | G7 | C F | C G7 | C",
  },
  {
    id: "ru_plate",
    title: "Dust on the Plate",
    bpm: 152,
    meter: 4,
    key: "G",
    accompaniment: "march",
    melody:
      "eG4 eB4 eD5 eG5 qF#5 qD5 | eE5 eC5 eE5 eG5 hD5 | eC5 eE5 eA5 eG5 eF#5 eE5 eD5 eC5 | qB4 qD5 hG5",
    chords: "G D7 | C G | Am D7 | G",
  },
  {
    id: "ru_tally",
    title: "Hang a Number",
    bpm: 160,
    meter: 4,
    key: "Bb",
    swing: true,
    accompaniment: "stride",
    melody:
      "tF4 tBb4 tD5 qF5 tF4 tBb4 tD5 qG5 | eF5 eD5 eBb4 eD5 hC5 | tF4 tA4 tC5 qEb5 tF4 tA4 tC5 qF5 | eD5 eF5 eA5 eF5 hBb5",
    chords: "Bb | F7 | F7 | F7 Bb",
  },
  {
    id: "ru_bells",
    title: "Ring It Up",
    bpm: 144,
    meter: 4,
    key: "D",
    accompaniment: "march",
    melody:
      "qD5 eF#5 eA5 qD5 eF#5 eA5 | qE5 eG5 eB5 hA5 | qG5 eF#5 eE5 qF#5 eE5 eD5 | qC#5 qE5 hD5",
    chords: "D | A7 | G D | A7 D",
  },
  {
    id: "ru_dash",
    title: "Third-Base Dash",
    bpm: 176,
    meter: 4,
    key: "F",
    accompaniment: "march",
    melody:
      "eF4 eG4 eA4 eBb4 eC5 eA4 eC5 eF5 | eE5 eC5 eBb4 eG4 hE4 | eG4 eA4 eBb4 eC5 eD5 eBb4 eD5 eG5 | eF5 eE5 eG5 eE5 hF5",
    chords: "F | C7 | Gm | C7 F",
  },
  {
    id: "ru_highfive",
    title: "High Fives",
    bpm: 136,
    meter: 4,
    key: "C",
    accompaniment: "pulse",
    claps: "...x...x",
    shout: "hey",
    melody:
      "eC5 eE5 qG5 eA5 eG5 qE5 | eF5 eA5 qC6 eA5 eF5 qA5 | eG5 eE5 qC5 eD5 eE5 qD5 | eE5 eD5 qC5 qC5 qr",
    chords: "C | F | C G7 | G7 C",
  },
]);

/** The ball is gone. Bigger, longer, brighter. */
export const HOMERUN = tunesFor("homerun", [
  {
    id: "hr_tell",
    title: "William Tell Finale",
    source: "Gioachino Rossini, 1829",
    bpm: 152,
    meter: 2,
    pickup: 0.5,
    key: "C",
    accompaniment: "march",
    melody:
      "sG4 sG4 | eG4 sG4 sG4 eG4 sG4 sG4 | eC5 eD5 eE5 sG4 sG4 | eG4 sG4 sG4 eC5 sE5 sE5 | eD5 eB4 eG4 sG4 sG4 | eG4 sG4 sG4 eG4 sG4 sG4 | eC5 eD5 eE5 sC5 sE5 | qG5 sG5 sF5 sE5 sD5 | eC5 eE5 eC5 er",
    chords: "C | C | C | G7 | C | C | G7 | C",
  },
  {
    id: "hr_hallelujah",
    title: "Hallelujah Chorus",
    source: "George Frideric Handel, 1741",
    bpm: 112,
    meter: 4,
    key: "C",
    accompaniment: "pulse",
    melody:
      "q.C5 eG4 eA4 eG4 qr | q.C5 eG4 eA4 eG4 er sC5 sC5 | eC5 eG4 er sC5 sC5 eC5 eG4 qr | qC5 qB4 hC5",
    chords: "C | C | C | G7 C",
  },
  {
    id: "hr_orbit",
    title: "Out of the Yard",
    bpm: 152,
    meter: 4,
    key: "G",
    accompaniment: "march",
    melody:
      "tD4 tG4 tB4 qD5 tG4 tB4 tD5 qG5 | hB5 qA5 qG5 | eE5 eG5 eC6 eG5 eD5 eG5 eB5 eG5 | qA5 qF#5 hD5 | tD4 tG4 tB4 qD5 tG4 tB4 tD5 qG5 | hB5 qC6 qB5 | eA5 eB5 eA5 eF#5 eD5 eE5 eF#5 eA5 | hG5 hG5",
    chords: "G | G | C G | D7 | G | G7 C | D7 | G",
  },
  {
    id: "hr_lap",
    title: "Victory Lap",
    bpm: 168,
    meter: 4,
    key: "Bb",
    swing: true,
    accompaniment: "stride",
    melody:
      "eBb4 eD5 eF5 eBb5 qA5 qF5 | eG5 eEb5 eG5 eBb5 hF5 | eBb4 eD5 eF5 eBb5 qC6 qA5 | qBb5 eAb5 eG5 hF5 | eEb5 eG5 eBb5 eG5 qC6 qBb5 | eD5 eF5 eBb5 eF5 qG5 qF5 | eEb5 eD5 eC5 eEb5 eD5 eC5 eA4 eC5 | qBb4 qF5 hBb5",
    chords: "Bb F7 | Eb Bb | Bb F7 | Bb7 | Eb | Bb | F7 | Bb",
  },
  {
    id: "hr_fireworks",
    title: "Skyrocket",
    bpm: 144,
    meter: 4,
    key: "C",
    accompaniment: "march",
    melody:
      "sC5 sD5 sE5 sF5 qG5 sC5 sD5 sE5 sF5 qG5 | qA5 eF5 eA5 hG5 | sD5 sE5 sF5 sG5 qA5 sD5 sE5 sF5 sG5 qA5 | qB5 eG5 eB5 hC6",
    chords: "C | F C | Dm | G7 C",
  },
  {
    id: "hr_moonshot",
    title: "Moonshot Polka",
    bpm: 132,
    meter: 2,
    key: "F",
    accompaniment: "march",
    melody:
      "eC5 sC5 sD5 eC5 eA4 | eF5 eC5 qA4 | eD5 sD5 sE5 eD5 eBb4 | eG5 eD5 qBb4 | eC5 sC5 sD5 eE5 eG5 | eBb5 eG5 qE5 | eF5 eA5 eG5 eE5 | qF5 qF5",
    chords: "F | F | Bb | Gm | C7 | C7 | F C7 | F",
  },
]);
