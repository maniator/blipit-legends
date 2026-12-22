import { tunesFor } from "./define";

export const PREGAME = tunesFor("pregame", [
  {
    id: "pg_post",
    title: "Call to the Post",
    source: "Traditional bugle call",
    bpm: 116,
    meter: 4,
    key: "C",
    accompaniment: "none",
    phrase: 2,
    melody:
      "sG4 sC5 eE5 sG5 sG5 eG5 sE5 sE5 eE5 sC5 sE5 eC5 | hG4 hr | sG4 sC5 eE5 sG5 sG5 eG5 sE5 sC5 eG4 qC5 | hC5 hr",
    chords: "C | C | C | C",
  },
  {
    id: "pg_beautiful",
    title: "America the Beautiful",
    source: "Samuel A. Ward, 1882",
    bpm: 96,
    meter: 4,
    pickup: 1,
    key: "C",
    accompaniment: "sustain",
    melody:
      "qG4 | q.G4 eE4 qE4 qG4 | q.G4 eD4 qD4 qE4 | qF4 qG4 qA4 qB4 | h.G4 qG4 | q.G4 eE4 qE4 qG4 | q.G4 eD4 qD4 qD5 | qC#5 qD5 qE5 qA4 | h.D5 qG4 | q.E5 eE5 qD5 qC5 | q.C5 eB4 qB4 qC5 | qD5 qB4 qA4 qG4 | h.C5 qC5 | q.C5 eA4 qA4 qC5 | q.C5 eG4 qG4 qA4 | qA4 qC5 qG4 qD5 | wC5",
    chords: "C | G | G7 | C | C | G | A7 | G | C | G7 | G7 | C | F | C | F G7 | C",
  },
  {
    id: "pg_gates",
    title: "Gates Open at Six",
    bpm: 126,
    meter: 4,
    key: "G",
    accompaniment: "march",
    melody:
      "qD5 eB4 eD5 qG5 qD5 | qE5 eC5 eE5 hG5 | qD5 eB4 eD5 qG5 qB4 | qA4 eB4 eC5 hD5 | qE5 eC5 eE5 qG5 qE5 | qD5 eB4 eD5 hG4 | qA4 eB4 eC5 qD5 qF#5 | hG5 hG5",
    chords: "G | C | G | D7 | C | G | D7 | G",
  },
  {
    id: "pg_chalk",
    title: "Fresh Chalk",
    bpm: 144,
    meter: 4,
    key: "Bb",
    swing: true,
    accompaniment: "stride",
    melody:
      "eF4 eBb4 eD5 eF5 qD5 qBb4 | eG4 eC5 eEb5 eG5 hEb5 | eF5 eEb5 eC5 eA4 qF4 qA4 | eBb4 eC5 eD5 eF5 hD5 | eG5 eF5 eEb5 eD5 qEb5 qG5 | eF5 eEb5 eD5 eC5 hBb4 | eC5 eD5 eEb5 eC5 eA4 eG4 eF4 eA4 | qBb4 qD5 hBb4",
    chords: "Bb | Eb | F7 | Bb | Eb | Bb | F7 | Bb",
  },
  // For the short waits at Brisk and Fast.
  {
    id: "pg_brief_gates",
    title: "Gates Are Open",
    bpm: 112,
    meter: 2,
    key: "C",
    accompaniment: "march",
    brief: true,
    melody: "eC5 eE5 eG5 eE5 | eA5 eF5 qC5 | eB4 eD5 eG5 eF5 | eE5 eD5 qC5",
    chords: "C | F | G7 | C",
  },
  {
    id: "pg_brief_first_seat",
    title: "First One Seated",
    bpm: 116,
    meter: 2,
    key: "F",
    accompaniment: "march",
    brief: true,
    melody: "sC5 sC5 eC5 eF5 eA5 | eG5 eE5 qC5 | eD5 eF5 eE5 eG5 | eA5 eG5 qF5",
    chords: "F | C7 | Bb C7 | F",
  },
  {
    id: "pg_button_fanfare",
    title: "Pocket Fanfare",
    bpm: 176,
    meter: 2,
    key: "C",
    accompaniment: "pulse",
    brief: true,
    melody: "sG4 sG4 eG4 eC5 eE5 | eG5 eB4 qC5",
    chords: "C | G7 C",
  },
  {
    id: "pg_button_anthem",
    title: "Hats Back On",
    bpm: 176,
    meter: 2,
    key: "Bb",
    accompaniment: "pulse",
    brief: true,
    melody: "eBb4 eD5 eF5 eD5 | eEb5 eA4 qBb4",
    chords: "Bb | F7 Bb",
  },
]);

export const STRETCH = tunesFor("stretch", [
  {
    id: "st_ball_game",
    title: "Take Me Out to the Ball Game",
    source: "Albert Von Tilzer, 1908",
    bpm: 156,
    meter: 3,
    key: "C",
    accompaniment: "waltz",
    claps: ".xx",
    sung: true,
    melody:
      "hC4 qC5 | qA4 qG4 qE4 | h.G4 | h.D4 | hC4 qC5 | qA4 qG4 qE4 | h.G4~ | h.G4 | qA4 qG#4 qA4 | qE4 qF4 qG4 | hA4 qF4 | h.D4 | hA4 qA4 | qA4 qB4 qC5 | qD5 qB4 qA4 | qG4 qE4 qD4 | hC4 qC5 | qA4 qG4 qE4 | h.G4 | h.D4 | qC4 qC4 qD4 | qE4 qF4 qG4 | h.A4~ | qA4 qA4 qB4 | h.C5 | h.C5 | qC5 qB4 qA4 | qG4 qF#4 qG4 | h.A4 | h.B4 | h.C5~ | h.C5",
    chords:
      "C | C | G7 | G7 | C | C | G7 | G7 | A7 | A7 | Dm | Dm | D7 | D7 | G7 | G7 | C | C | G7 | G7 | C | C7 | F | F | F | F#dim | C | A7 | D7 | G7 | C | C",
  },
  // At Fast there is no time to sing.
  {
    id: "st_button_feet",
    title: "Everybody Up",
    bpm: 176,
    meter: 2,
    key: "C",
    accompaniment: "pulse",
    brief: true,
    melody: "eC5 sC5 sE5 eG5 eE5 | eD5 eB4 qC5",
    chords: "C | G7 C",
  },
]);

export const VICTORY = tunesFor("victory", [
  {
    id: "vi_joy",
    title: "Ode to Joy",
    source: "Ludwig van Beethoven, 1824",
    bpm: 144,
    meter: 4,
    key: "C",
    accompaniment: "march",
    melody:
      "qE5 qE5 qF5 qG5 | qG5 qF5 qE5 qD5 | qC5 qC5 qD5 qE5 | q.E5 eD5 hD5 | qE5 qE5 qF5 qG5 | qG5 qF5 qE5 qD5 | qC5 qC5 qD5 qE5 | q.D5 eC5 hC5",
    chords: "C | G7 | C | C G7 | C | G7 | C | G7 C",
  },
  {
    id: "vi_streamers",
    title: "Streamers from the Upper Deck",
    bpm: 152,
    meter: 4,
    key: "G",
    accompaniment: "march",
    claps: ".x.x",
    melody:
      "eG5 eF#5 eG5 eD5 eB4 eD5 qG5 | eA5 eG5 eE5 eC5 hE5 | eF#5 eE5 eF#5 eD5 eA4 eD5 qF#5 | eG5 eA5 eB5 eG5 hD5 | eC6 eB5 eA5 eG5 qE5 qG5 | eB5 eA5 eG5 eD5 qB4 qD5 | eE5 eF#5 eG5 eA5 qD5 qF#5 | hG5 hG5",
    chords: "G | C | D7 | G | C | G | Am D7 | G",
  },
  {
    id: "vi_lights",
    title: "Leave the Lights On",
    bpm: 160,
    meter: 4,
    key: "F",
    swing: true,
    accompaniment: "stride",
    melody:
      "eC5 eF5 eA5 eF5 eG5 eF5 qD5 | eC5 eA4 eC5 eD5 hC5 | eD5 eF5 eBb5 eF5 eA5 eF5 qC5 | eBb4 eD5 eG5 eF5 hE5 | eC5 eF5 eA5 eF5 eG5 eF5 qD5 | eEb5 eD5 eC5 eA4 hF5 | eD5 eBb4 eD5 eF5 eE5 eC5 eE5 eG5 | qF5 qC5 hF5",
    chords: "F Bb | F | Bb F | C7 | F Bb | F7 | Bb C7 | F",
  },
]);

export const POSTGAME = tunesFor("postgame", [
  {
    id: "po_syne",
    title: "Auld Lang Syne",
    source: "Traditional Scottish, 1799",
    bpm: 108,
    meter: 4,
    pickup: 1,
    key: "C",
    accompaniment: "sustain",
    melody:
      "qG4 | q.C5 eC5 qC5 qE5 | q.D5 eC5 qD5 qE5 | q.C5 eC5 qE5 qG5 | h.A5 qA5 | q.G5 eE5 qE5 qC5 | q.D5 eC5 qD5 qE5 | q.C5 eA4 qA4 qG4 | h.C5 qA5 | q.G5 eE5 qE5 qC5 | q.D5 eC5 qD5 qA5 | q.G5 eE5 qE5 qG5 | h.A5 qC6 | q.G5 eE5 qE5 qC5 | q.D5 eC5 qD5 qE5 | q.C5 eA4 qA4 qG4 | wC5",
    chords: "C | G7 | C | F | C | G7 | F G7 | C | C | G7 | C | F | C | G7 | F G7 | C",
  },
  {
    id: "po_parking",
    title: "Slow Line in the Parking Lot",
    bpm: 104,
    meter: 4,
    key: "F",
    swing: true,
    accompaniment: "stride",
    melody:
      "qA4 eC5 eD5 hC5 | qBb4 eA4 eG4 hBb4 | qA4 eF4 eG4 qA4 qD5 | qC5 eB4 eBb4 hG4 | qA4 eC5 eD5 hF5 | qEb5 eD5 eC5 hBb4 | qA4 eC5 eA4 qG4 qE4 | wF4",
    chords: "F | C7 | F Dm | C7 | F | F7 Bb | F C7 | F",
  },
  {
    id: "po_moths",
    title: "Moths in the Light Towers",
    bpm: 150,
    meter: 3,
    key: "G",
    accompaniment: "waltz",
    melody:
      "hD5 qB4 | hG4 qB4 | qE5 qD5 qC5 | h.A4 | hC5 qA4 | hF#4 qA4 | qD5 qC5 qA4 | h.B4 | hD5 qB4 | hG5 qF#5 | qE5 qD5 qC5 | hE5 qC5 | hB4 qD5 | qC5 qA4 qF#4 | h.G4~ | hG4 qr",
    chords: "G | G | C | Am | D7 | D7 | D7 | G | G | G7 | C | C | G | D7 | G | G",
  },
]);

/** Something to hum while a new arm walks in from the bullpen. */
export const PITCHING_CHANGE = tunesFor("pitching_change", [
  {
    id: "pc_gate",
    title: "The Bullpen Gate",
    bpm: 120,
    meter: 4,
    key: "G",
    accompaniment: "march",
    melody:
      "qD4 qG4 qB4 eA4 eG4 | qA4 qF#4 hD4 | qE4 qA4 qC5 eB4 eA4 | qB4 qG4 hD5 | qE5 qC5 qG4 eC5 eE5 | qD5 qB4 hG4 | qA4 qC5 qF#4 eA4 eC5 | qB4 qA4 hG4",
    chords: "G | D7 | Am | G | C | G | D7 | G",
  },
  {
    id: "pc_longwalk",
    title: "It's a Long Walk",
    bpm: 108,
    meter: 4,
    key: "C",
    swing: true,
    accompaniment: "stride",
    melody:
      "eE4 eG4 eC5 eB4 qA4 qG4 | eF4 eA4 eD5 eC5 hB4 | eE4 eG4 eC5 eE5 qD5 qA4 | eG4 eA4 eB4 eD5 hC5 | eA4 eC5 eF5 eE5 qD5 qC5 | eG4 eC5 eE5 eD5 qC5 qA4 | eD4 eF4 eA4 eC5 eB4 eA4 eG4 eB4 | wC5",
    chords: "C | F G7 | C D7 | G7 C | F | C Am | D7 G7 | C",
  },
  {
    id: "pc_danube",
    title: "The Blue Danube",
    source: "Johann Strauss II, 1866",
    bpm: 176,
    meter: 3,
    pickup: 1,
    key: "C",
    accompaniment: "waltz",
    melody:
      "qC4 | qC4 qE4 qG4 | hG4 qG5 | hG5 qE5 | hE5 qC4 | qC4 qE4 qG4 | hG4 qG5 | hG5 qF5 | hF5 qB3 | qB3 qD4 qA4 | hA4 qA5 | hA5 qF5 | hF5 qB3 | qB3 qD4 qA4 | hA4 qA5 | hA5 qE5 | hE5 qr",
    chords: "C | C | C | C | C | C | G7 | G7 | G7 | G7 | G7 | G7 | G7 | G7 | C | C",
  },
  {
    id: "pc_warmups",
    title: "Eight Warm-Up Tosses",
    bpm: 132,
    meter: 4,
    key: "Eb",
    accompaniment: "march",
    melody:
      "eEb5 eBb4 eG4 eBb4 qEb5 qG5 | eF5 eD5 eBb4 eD5 hF5 | eAb5 eF5 eD5 eF5 qBb4 qD5 | eEb5 eF5 eG5 eEb5 hBb4 | eC5 eEb5 eAb5 eG5 qF5 qEb5 | eBb4 eEb5 eG5 eF5 hEb5 | eD5 eEb5 eF5 eAb5 eG5 eF5 eD5 eBb4 | hEb5 hEb5",
    chords: "Eb | Bb7 | Bb7 | Eb | Ab | Eb | Bb7 | Eb",
  },
  // For the short walk in at Fast.
  {
    id: "pc_button_door",
    title: "Bullpen Door",
    bpm: 176,
    meter: 2,
    key: "C",
    accompaniment: "pulse",
    brief: true,
    melody: "eG5 sE5 sC5 eA4 eC5 | eD5 eB4 qC5",
    chords: "C | G7 C",
  },
  {
    id: "pc_button_ball",
    title: "Hand Over the Ball",
    bpm: 176,
    meter: 2,
    key: "G",
    accompaniment: "pulse",
    brief: true,
    melody: "eB4 eD5 eG5 eE5 | eD5 eF#4 qG4",
    chords: "G | D7 G",
  },
]);
