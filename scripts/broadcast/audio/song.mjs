/**
 * "Take Me Out to the Ball Game" (words Jack Norworth, music Albert Von Tilzer, 1908, public
 * domain) as a crowd sings it. Key, tempo and rhythm must match `st_ball_game` in
 * packages/broadcast/src/audio/organ/repertoire/ceremony.ts.
 */
export const SONG_BPM = 156;

const SYLLABLES = {
  take: "/tˈAk/",
  me: "/mˈi/",
  out: "/ˈWt/",
  to: "/tˈu/",
  the: "/ðˈə/",
  ball: "/bˈɔl/",
  game: "/ɡˈAm/",
  with: "/wˈɪð/",
  crowd: "/kɹˈWd/",
  buy: "/bˈI/",
  some: "/sˈʌm/",
  pea: "/pˈi/",
  nuts: "/nˈʌts/",
  and: "/ˈænd/",
  crack: "/kɹˈæk/",
  er: "/ˈɚ/",
  jack: "/ʤˈæk/",
  i: "/ˈI/",
  dont: "/dˈOnt/",
  care: "/kˈɛɹ/",
  if: "/ˈɪf/",
  nev: "/nˈɛv/",
  get: "/ɡˈɛt/",
  back: "/bˈæk/",
  let: "/lˈɛt/",
  root: "/ɹˈut/",
  for: "/fˈɔɹ/",
  home: "/hˈOm/",
  team: "/tˈim/",
  they: "/ðˈA/",
  win: "/wˈɪn/",
  its: "/ˈɪts/",
  a: "/ˈA/",
  shame: "/ʃˈAm/",
  one: "/wˈʌn/",
  two: "/tˈu/",
  three: "/θɹˈi/",
  strikes: "/stɹˈIks/",
  youre: "/jˈʊɹ/",
  at: "/ˈæt/",
  old: "/ˈOld/",
};

/** [syllable, note, quarter notes] */
const SCORE = `
take C4 2, me C5 1, out A4 1, to G4 1, the E4 1, ball G4 3, game D4 3,
take C4 2, me C5 1, out A4 1, with G4 1, the E4 1, crowd G4 6,
buy A4 1, me G#4 1, some A4 1, pea E4 1, nuts F4 1, and G4 1, crack A4 2, er F4 1, jack D4 3,
i A4 2, dont A4 1, care A4 1, if B4 1, i C5 1, nev D5 1, er B4 1, get A4 1, back G4 1, let E4 1, me D4 1,
root C4 2, root C5 1, root A4 1, for G4 1, the E4 1, home G4 3, team D4 3,
if C4 1, they C4 1, dont D4 1, win E4 1, its F4 1, a G4 1, shame A4 4, for A4 1, its B4 1,
one C5 3, two C5 3, three C5 1, strikes B4 1, youre A4 1, out G4 1, at F#4 1, the G4 1,
old A4 3, ball B4 3, game C5 6`;

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const SONG = (() => {
  let at = 0;
  return SCORE.split(",").map((entry) => {
    const [syllable, pitch, beats] = entry.trim().split(/\s+/);
    const midi = 12 * (Number(pitch.at(-1)) + 1) + STEPS[pitch[0]] + (pitch[1] === "#" ? 1 : 0);
    const note = {
      syllable,
      midi,
      at: (at * 60) / SONG_BPM,
      seconds: (Number(beats) * 60) / SONG_BPM,
    };
    at += Number(beats);
    return note;
  });
})();
export const SONG_SECONDS = SONG.at(-1).at + SONG.at(-1).seconds;

/** Voice and the octave it sings in. */
export const SINGERS = [
  ["af_bella", 0],
  ["af_heart", 0],
  ["af_kore", 0],
  ["af_sarah", 0],
  ["bf_emma", 0],
  ["af_nova", 0],
  ["am_adam", -12],
  ["am_eric", -12],
  ["am_fenrir", -12],
  ["am_michael", -12],
  ["am_puck", -12],
  ["bm_george", -12],
];
export const SONG_LINES = SINGERS.flatMap(([voice]) =>
  Object.values(SYLLABLES).map((text) => [text, voice, 0.8]),
);
export const syllableLine = (syllable, voice) => [SYLLABLES[syllable], voice, 0.8];
