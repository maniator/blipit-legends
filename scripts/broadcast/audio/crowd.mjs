import { addSound, addStadium, createNoise, createStereo, level, RATE, soften } from "./dsp.mjs";
import { singSong } from "./sing.mjs";
import { SONG_SECONDS } from "./song.mjs";

/** Extra audio on both ends of a loop, so decoder padding never reaches the loop points. */
export const LOOP_MARGIN = 0.5;

const pick = (list, noise) => list[Math.floor(noise() * list.length)];

/** Sizes from children to big men; most are ordinary. */
const bodyPitch = (noise, lift) =>
  (noise() < 0.1 ? 1.22 + noise() * 0.2 : 0.88 + noise() * 0.26) * lift;

const addPeople = (scene, voices, options) => {
  const { seed, count, when, lift = 1, near = 0.15, wrap = 0, gain = 1 } = options;
  const noise = createNoise(seed);
  for (let i = 0; i < count; i++) {
    const distance = noise() < near ? noise() * 0.4 : 0.5 + noise() * 0.5;
    addSound(scene, pick(voices, noise), {
      at: when(noise),
      pitch: bodyPitch(noise, lift),
      pan: noise() * 2 - 1,
      distance,
      gain: gain * (1.05 - distance) * (0.6 + noise() * 0.6),
      wrap,
    });
  }
};

/**
 * People clapping, each with their own hands, tempo and stamina. Nobody keeps perfect time: a
 * clapper drifts, stumbles, and never strikes twice quite the same way.
 */
const addApplause = (scene, claps, { seed, people, envelope, gain, wrap = 0 }) => {
  const noise = createNoise(seed);
  const seconds = scene[0].length / RATE;
  for (let person = 0; person < people; person++) {
    const hands = [pick(claps, noise), pick(claps, noise), pick(claps, noise)];
    const size = 0.82 + noise() * 0.4;
    const pan = noise() * 2 - 1;
    const distance = noise();
    const stamina = 0.4 + noise() * 0.9;
    let every = 0.19 + noise() * 0.17;
    for (let at = noise() * 0.9; at < seconds; at += every * (0.86 + noise() * 0.28)) {
      every = Math.min(0.42, Math.max(0.17, every * (0.97 + noise() * 0.065)));
      const keen = envelope(at) * stamina;
      if (keen < 0.18) {
        at += 0.2;
        continue;
      }
      if (noise() < 0.05) continue;
      addSound(scene, pick(hands, noise), {
        at,
        pan,
        gain: gain * (1.1 - distance) * Math.min(1, keen) * (0.45 + noise() * 0.55),
        rate: RATE,
        pitch: size * (0.95 + noise() * 0.1),
        distance: distance * 0.6,
        wrap,
      });
    }
  }
};

/**
 * Lays a real crowd under the invented one. Two different stretches go left and right, so one
 * microphone recording fills the stands.
 */
const addReal = (scene, wave, { at = 0, from = 0, seconds, gain, pitch = 1, apart = 0.37, hz }) => {
  const length = Math.floor(seconds * RATE * pitch);
  [-0.65, 0.65].forEach((pan, side) => {
    const start = Math.floor((from + side * apart) * RATE);
    if (start + length > wave.length) throw new Error(`Recording ends before ${from + seconds} s`);
    const part = wave.slice(start, start + length);
    const edge = Math.min(0.15 * RATE, part.length / 3);
    const tail = Math.min(1.1 * RATE, part.length / 2);
    const faded = part.map((v, i) => v * Math.min(1, i / edge, (part.length - 1 - i) / tail));
    addSound(scene, hz ? soften([faded], hz)[0] : faded, {
      at: at + side * 0.02,
      pan,
      gain,
      rate: RATE,
      pitch: pitch * (1 - side * 0.03),
    });
  });
};

/** A real recording made to run around a loop, overlapping itself where its ends meet. */
const addRealBed = (scene, wave, { gain, pan, pitch }) => {
  const total = scene[0].length;
  const overlap = RATE;
  const body = wave.length - 2 * Math.floor(0.6 * RATE);
  const turns = Math.ceil((total * pitch) / (body - overlap));
  const length = Math.floor((total * pitch) / turns) + overlap;
  for (let turn = 0; turn < turns; turn++) {
    const slack = Math.max(0, body - length);
    const start = Math.floor(0.6 * RATE + (turn % 2) * slack);
    const part = wave.slice(start, start + length).map((v, i, all) => {
      const near = Math.min(1, i / overlap, (all.length - 1 - i) / overlap);
      return v * Math.sin((near * Math.PI) / 2);
    });
    addSound(scene, part, {
      at: (turn * total) / turns / RATE,
      gain,
      pan,
      pitch,
      rate: RATE,
      wrap: total,
    });
  }
};

/** Copies the loop's far end in front and its start behind. */
const withMargins = (scene) =>
  scene.map((channel) => {
    const margin = Math.floor(LOOP_MARGIN * RATE);
    const out = new Float32Array(channel.length + 2 * margin);
    out.set(channel.subarray(channel.length - margin), 0);
    out.set(channel, margin);
    out.set(channel.subarray(0, margin), margin + channel.length);
    return out;
  });

const swell = (rise, hold, fall) => (t) =>
  t < rise ? t / rise : t < rise + hold ? 1 : Math.exp(-(t - rise - hold) / fall);
/** Start times bunched just after the moment, with stragglers. */
const burst = (spread, straggle) => (noise) =>
  0.03 + noise() ** 1.7 * spread + (noise() < 0.25 ? noise() * straggle : 0);

const bed = ({ voices, real }, { seed, seconds, talkers, cheers, applause = 0, ballpark }) => {
  const scene = createStereo(seconds);
  const wrap = scene[0].length;
  const anywhere = (noise) => noise() * seconds;
  addPeople(scene, voices.chatter, {
    seed: `${seed}t`,
    count: talkers,
    when: anywhere,
    wrap,
    near: 0.16,
  });
  addPeople(scene, voices.cheer, {
    seed: `${seed}c`,
    count: cheers,
    when: anywhere,
    wrap,
    near: 0.02,
    gain: 0.5,
  });
  if (applause) {
    addApplause(scene, real.clap, {
      seed,
      people: 14,
      envelope: () => 0.7,
      gain: applause,
      wrap,
    });
  }
  real.ballpark.forEach((wave, i) =>
    addRealBed(scene, wave, { gain: ballpark, pan: i ? 0.7 : -0.7, pitch: i ? 0.96 : 1.03 }),
  );
  return withMargins(level(soften(addStadium(scene, { wrap: true, wet: 0.45 }), 5500), -25));
};

const reaction = ({ voices, real }, spec) => {
  const { seed, seconds, kinds = {}, applause, loudness, layers = [] } = spec;
  const scene = createStereo(seconds);
  for (const [kind, options] of Object.entries(kinds)) {
    addPeople(scene, voices[kind], { seed: `${seed}${kind}`, ...options });
  }
  if (applause) addApplause(scene, real.clap, { seed, ...applause });
  for (const [kind, index, layer] of layers) addReal(scene, real[kind][index], layer);
  return level(soften(addStadium(scene, { wet: 0.4 }), 9000), loudness, {
    fade: Math.min(1, seconds * 0.25),
  });
};

/** A hit or a home run: a real crowd in the middle, our own voices and hands around it. */
const cheer = (cast, seed, { big, layers }) =>
  reaction(cast, {
    seed,
    seconds: big ? 9.5 : 5,
    kinds: {
      cheer: {
        count: big ? 420 : 150,
        when: burst(big ? 6 : 2.2, big ? 2.5 : 1.5),
        lift: big ? 1.12 : 1.06,
        gain: 0.4,
      },
    },
    applause: {
      people: big ? 60 : 36,
      envelope: big ? swell(1.2, 6, 1.5) : swell(0.5, 2.4, 1),
      gain: big ? 0.5 : 0.45,
    },
    layers,
    loudness: big ? -15 : -17,
  });

const sigh = (cast, kind, seed, options) =>
  reaction(cast, {
    seed,
    seconds: options.seconds,
    kinds: {
      [kind]: {
        count: options.count,
        when: burst(options.spread, options.spread),
        lift: options.lift,
        gain: 0.5,
      },
    },
    layers: options.layers,
    loudness: options.loudness,
  });

const bell = (noise) => noise() + noise() + noise() - 1.5;

/** Seconds into a clap by which half of it has been heard. */
const middle = (wave) => {
  const total = wave.reduce((sum, v) => sum + v * v, 0);
  let heard = 0;
  return wave.findIndex((v) => (heard += v * v) >= total / 2) / RATE;
};
/** Where the crowd's hands meet in a clap clip. Matches CLAP_LEAD in crowdPlayer.ts. */
const CLAP_AT = 0.13;

/** One beat of a crowd clapping along: most near it, some late, a few early. */
const clapBeat = ({ real }, seed) => {
  const noise = createNoise(seed);
  const scene = createStereo(1.1);
  for (let i = 0; i < 46; i++) {
    const together = i < 14;
    const distance = noise();
    const wave = pick(together ? real.group_clap : real.clap, noise);
    const pitch = 0.82 + noise() * 0.36;
    const meets = CLAP_AT + bell(noise) * 0.026 + (noise() < 0.12 ? 0.03 + noise() * 0.04 : 0);
    addSound(scene, wave, {
      at: Math.max(0, meets - middle(wave) / pitch),
      distance: distance * 0.55,
      pan: noise() * 2 - 1,
      gain: (1.05 - distance) * (0.4 + noise() * 0.6),
      rate: RATE,
      pitch,
    });
  }
  // Short and nearly dry: long tails on a rhythm run together into a wash.
  return level(soften(addStadium(scene, { seconds: 0.4, wet: 0.22 }), 9000), -22, { fade: 0.3 });
};

/** Many throats on one beat. */
const unison = ({ voices }, seed, kind) => {
  const noise = createNoise(seed);
  const scene = createStereo(1.9);
  for (let i = 0; i < 220; i++) {
    const distance = noise();
    addSound(scene, pick(voices[kind], noise), {
      at: 0.08 + bell(noise) * 0.045,
      distance: distance * 0.6,
      pan: noise() * 2 - 1,
      gain: 1.05 - distance,
      pitch: bodyPitch(noise, 1.12),
    });
  }
  return level(soften(addStadium(scene, { seconds: 0.9, wet: 0.4 }), 8500), -16, { fade: 0.3 });
};

const CHEERS = {
  cheer_1: [
    ["basket_cheer", 0, { from: 12, seconds: 5, gain: 0.55 }],
    ["stadium_applause", 0, { at: 0.35, seconds: 4.4, gain: 0.8 }],
  ],
  cheer_2: [
    ["gym_cheer", 1, { from: 0.9, seconds: 5, gain: 0.9, hz: 2600 }],
    ["hall_applause", 0, { at: 0.2, from: 0.8, seconds: 4.8, gain: 0.45, pitch: 0.95 }],
  ],
  cheer_3: [
    ["match_cheer", 0, { from: 8, seconds: 5, gain: 0.7, pitch: 1.04 }],
    ["gym_cheer", 0, { from: 0.2, seconds: 5, gain: 0.6, hz: 2600 }],
  ],
  roar_1: [
    ["match_cheer", 0, { from: 0.8, seconds: 9.5, gain: 1 }],
    ["gym_cheer", 1, { from: 1, seconds: 8, gain: 0.6, pitch: 0.95, hz: 2600 }],
    ["stadium_applause", 0, { at: 3, seconds: 5, gain: 0.5 }],
  ],
  roar_2: [
    ["match_cheer", 0, { from: 7.5, seconds: 9.5, gain: 0.9, pitch: 0.95 }],
    ["basket_cheer", 0, { from: 12.1, seconds: 4, gain: 0.45 }],
    ["ballpark_applause", 0, { at: 2.5, from: 13.5, seconds: 4.6, gain: 0.6 }],
  ],
};

/** name → () => stereo scene. `cast` is { voices, real }: invented people and recorded crowds. */
export const crowdClips = (cast) => ({
  bed_low: () => bed(cast, { seed: "low", seconds: 17, talkers: 60, cheers: 3, ballpark: 1.3 }),
  bed_high: () =>
    bed(cast, {
      seed: "high",
      seconds: 13,
      talkers: 90,
      cheers: 120,
      applause: 0.25,
      ballpark: 1.7,
    }),
  ...Object.fromEntries(
    Object.entries(CHEERS).map(([name, layers]) => [
      name,
      () => cheer(cast, name, { big: name.startsWith("roar"), layers }),
    ]),
  ),
  applause_1: () =>
    reaction(cast, {
      seed: "applause1",
      seconds: 5.5,
      kinds: { cheer: { count: 30, when: burst(2.5, 1) } },
      applause: { people: 34, envelope: swell(0.6, 2.4, 1.2), gain: 0.5 },
      layers: [
        ["stadium_applause", 0, { seconds: 5.2, gain: 0.7 }],
        ["hall_applause", 1, { from: 0.4, seconds: 5.4, gain: 0.7 }],
      ],
      loudness: -19,
    }),
  applause_2: () =>
    reaction(cast, {
      seed: "applause2",
      seconds: 4.5,
      kinds: { cheer: { count: 18, when: burst(2, 1) } },
      applause: { people: 26, envelope: swell(0.5, 1.6, 1), gain: 0.5 },
      layers: [["hall_applause", 2, { from: 0.4, seconds: 4.4, gain: 1 }]],
      loudness: -20,
    }),
  groan_1: () =>
    sigh(cast, "groan", "groan1", {
      seconds: 3.2,
      count: 330,
      spread: 0.45,
      lift: 0.95,
      loudness: -18,
      layers: [["aww", 0, { at: 0.1, seconds: 1.9, gain: 1, apart: 0.03 }]],
    }),
  groan_2: () =>
    sigh(cast, "groan", "groan2", {
      seconds: 2.8,
      count: 260,
      spread: 0.6,
      lift: 0.92,
      loudness: -19,
      layers: [["aww", 0, { at: 0.15, seconds: 1.9, gain: 0.8, pitch: 0.92, apart: 0.03 }]],
    }),
  gasp_1: () =>
    sigh(cast, "gasp", "gasp1", {
      seconds: 2,
      count: 300,
      spread: 0.22,
      lift: 1.05,
      loudness: -19,
      layers: [["gasp", 0, { from: 0.3, seconds: 1.8, gain: 0.5 }]],
    }),
  gasp_2: () =>
    sigh(cast, "gasp", "gasp2", {
      seconds: 2,
      count: 260,
      spread: 0.3,
      lift: 1.08,
      loudness: -20,
      layers: [["gasp", 0, { from: 2.6, seconds: 1.7, gain: 0.45, pitch: 1.05 }]],
    }),
  boo_1: () =>
    sigh(cast, "boo", "boo1", {
      seconds: 4.2,
      count: 330,
      spread: 1.4,
      lift: 0.93,
      loudness: -19,
      layers: [["boo", 0, { seconds: 4.2, gain: 0.8 }]],
    }),
  boo_2: () =>
    sigh(cast, "boo", "boo2", {
      seconds: 3.6,
      count: 260,
      spread: 1.1,
      lift: 0.95,
      loudness: -20,
      layers: [["boo", 0, { from: 2.6, seconds: 3.4, gain: 0.8, pitch: 0.95 }]],
    }),
  anticipate_1: () =>
    reaction(cast, {
      seed: "rise1",
      seconds: 6,
      kinds: {
        cheer: { count: 220, when: (noise) => 4.6 * Math.sqrt(noise()), lift: 1.08, gain: 0.8 },
      },
      applause: { people: 30, envelope: (t) => Math.min(1, t / 3), gain: 0.45 },
      loudness: -20,
    }),
  scatter_1: () => scattered(cast, "scatter1", 7),
  scatter_2: () => scattered(cast, "scatter2", 11),
  whistle_1: () => whistle("whistle1"),
  whistle_2: () => whistle("whistle2"),
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((i) => [`clap_${i}`, () => clapBeat(cast, `clap${i}`)]),
  ),
  shout_hey: () => unison(cast, "hey", "hey"),
  shout_charge: () => unison(cast, "charge", "charge"),
});

/** A few people in one row starting to clap. */
const scattered = ({ real }, seed, people) => {
  const scene = createStereo(3.6);
  addApplause(scene, real.clap, { seed, people, envelope: swell(0.3, 1.8, 0.7), gain: 1 });
  return level(soften(addStadium(scene, { seconds: 0.6, wet: 0.25 }), 8500), -25, { fade: 0.5 });
};

/** Two fingers in the mouth: a pure tone that jumps up and falls away. */
const whistle = (seed) => {
  const noise = createNoise(seed);
  const sound = new Float32Array(Math.floor(0.75 * RATE));
  const base = 1750 + noise() * 350;
  let phase = 0;
  for (let i = 0; i < sound.length; i++) {
    const t = i / RATE;
    const hz =
      t < 0.2 ? base + 2200 * t : base + 900 * Math.sin(Math.min(1, (t - 0.2) / 0.4) * 2.7);
    phase += (2 * Math.PI * hz) / RATE;
    const gap = Math.min(1, Math.abs(t - 0.2) / 0.02);
    sound[i] = Math.sin(phase) * gap * Math.min(1, t / 0.02, (0.75 - t) / 0.1) * 0.3;
  }
  const scene = createStereo(1.6);
  addSound(scene, sound, { at: 0, gain: 1, rate: RATE, distance: 0.2 });
  return level(addStadium(scene, { seconds: 1, wet: 0.5 }), -27, { fade: 0.3 });
};

export const VENDOR_CLIP = { distance: 0.35, loudness: -22 };
export const FAN_CLIP = { distance: 0.4, loudness: -23 };
/** One person somewhere in the seats, mono so each hearing can come from a new place. */
export const inTheStands = (voice, { distance, loudness }) => {
  const scene = createStereo(voice.length / 24000 + 0.8);
  addSound(scene, voice, { at: 0.01, gain: 1, distance });
  const [left] = level(addStadium(scene, { seconds: 0.9, dry: 0.7, wet: 0.4 }), loudness, {
    fade: 0.3,
  });
  return [left];
};

/** The whole park singing. `choir` comes from sing.mjs; the vowel of beat one falls at 0.15 s. */
export const singalong = (choir) => {
  const scene = createStereo(SONG_SECONDS + 1);
  const noise = createNoise("singalong");
  for (let person = 0; person < 72; person++) {
    const { octave, syllables } = choir[person % choir.length];
    const size = 0.92 + noise() * 0.2;
    const distance = person < 16 ? 0.15 + noise() * 0.2 : 0.35 + noise() * 0.45;
    addSound(scene, singSong(syllables, octave, { seed: `singer${person}`, size }), {
      at: 0,
      pitch: size,
      pan: noise() * 1.8 - 0.9,
      distance,
      gain: 1.05 - distance,
    });
  }
  return level(soften(addStadium(scene, { seconds: 1, dry: 0.75, wet: 0.35 }), 8500), -16, {
    fade: 0.5,
  });
};

/** Bench chatter: a handful of nearby men, mono so it can be placed at the dugout. */
export const dugoutClip = (voices) => {
  const seconds = 19;
  const scene = createStereo(seconds);
  const wrap = scene[0].length;
  voices.dugout.forEach((voice, i) =>
    addSound(scene, voice, { at: 0.8 + i * 3.1, gain: 1, distance: 0.35, wrap }),
  );
  const [left] = withMargins(level(addStadium(scene, { seconds: 0.6, wet: 0.3, wrap: true }), -20));
  return [left];
};
