import { addSound, addStadium, createNoise, createStereo, level, RATE, soften } from "./dsp.mjs";
import { singSong } from "./sing.mjs";
import { SONG_SECONDS } from "./song.mjs";

/** Extra audio on both ends of a loop, so decoder padding never reaches the loop points. */
export const LOOP_MARGIN = 0.5;

const pick = (list, noise) => list[Math.floor(noise() * list.length)];

/** Sizes from children to big men; most are ordinary. */
const bodyPitch = (noise, lift) =>
  (noise() < 0.12 ? 1.35 + noise() * 0.25 : 0.88 + noise() * 0.26) * lift;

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

const clapSound = (noise) => {
  const out = new Float32Array(Math.floor(0.05 * RATE));
  const hz = 650 + noise() * 850;
  const f = 2 * Math.sin((Math.PI * hz) / RATE);
  let low = 0;
  let band = 0;
  for (let i = 0; i < out.length; i++) {
    const strike = i < 0.0022 * RATE ? noise() * 2 - 1 : (noise() * 2 - 1) * 0.02;
    low += f * band;
    band += f * (strike - low - 0.75 * band);
    out[i] = band * Math.exp(-i / (0.009 * RATE));
  }
  return out;
};

const addApplause = (scene, { seed, people, envelope, gain, wrap = 0 }) => {
  const noise = createNoise(seed);
  const seconds = scene[0].length / RATE;
  for (let person = 0; person < people; person++) {
    const hands = clapSound(noise);
    const every = 0.2 + noise() * 0.14;
    const pan = noise() * 2 - 1;
    const distance = noise();
    const stamina = 0.4 + noise() * 0.9;
    for (let at = noise() * 0.9; at < seconds; at += every * (0.93 + noise() * 0.14)) {
      const keen = envelope(at) * stamina;
      if (keen < 0.18) continue;
      const loud = gain * (1.1 - distance) * Math.min(1, keen) * (0.7 + noise() * 0.3);
      addSound(scene, hands, { at, pan, gain: loud, rate: RATE, distance: distance * 0.6, wrap });
    }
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

const bed = (voices, { seed, seconds, talkers, cheers, applause = 0 }) => {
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
  if (applause) addApplause(scene, { seed, people: 8, envelope: () => 0.7, gain: applause, wrap });
  return withMargins(level(soften(addStadium(scene, { wrap: true, wet: 0.45 }), 5500), -22));
};

const reaction = (voices, spec) => {
  const { seed, seconds, kinds, applause, loudness } = spec;
  const scene = createStereo(seconds);
  for (const [kind, options] of Object.entries(kinds)) {
    addPeople(scene, voices[kind], { seed: `${seed}${kind}`, ...options });
  }
  if (applause) addApplause(scene, { seed, ...applause });
  return level(soften(addStadium(scene, { wet: 0.45 }), 8500), loudness, {
    fade: Math.min(1, seconds * 0.25),
  });
};

const cheer = (voices, seed, big) =>
  reaction(voices, {
    seed,
    seconds: big ? 9.5 : 5,
    kinds: {
      cheer: {
        count: big ? 900 : 380,
        when: burst(big ? 6 : 2.2, big ? 2.5 : 1.5),
        lift: big ? 1.16 : 1.1,
      },
    },
    applause: {
      people: big ? 40 : 28,
      envelope: big ? swell(1.2, 6, 1.5) : swell(0.5, 2.4, 1),
      gain: big ? 1.3 : 1.2,
    },
    loudness: big ? -15 : -17,
  });

const sigh = (voices, kind, seed, options) =>
  reaction(voices, {
    seed,
    seconds: options.seconds,
    kinds: {
      [kind]: {
        count: options.count,
        when: burst(options.spread, options.spread),
        lift: options.lift,
      },
    },
    loudness: options.loudness,
  });

/** Many hands or throats on one beat. */
const unison = (voices, seed, kind) => {
  const noise = createNoise(seed);
  const scene = createStereo(kind === "clap" ? 1 : 1.9);
  for (let i = 0; i < (kind === "clap" ? 70 : 220); i++) {
    const sound = kind === "clap" ? clapSound(noise) : pick(voices[kind], noise);
    const at = 0.03 + (noise() + noise() + noise()) * (kind === "clap" ? 0.018 : 0.035);
    const distance = noise();
    addSound(scene, sound, {
      at,
      distance: distance * 0.6,
      pan: noise() * 2 - 1,
      gain: 1.05 - distance,
      rate: kind === "clap" ? RATE : 24000,
      pitch: kind === "clap" ? 1 : bodyPitch(noise, 1.12),
    });
  }
  const loudness = kind === "clap" ? -22 : -16;
  // Nearly dry: a rhythm of claps with long tails runs together into a wash.
  const room = kind === "clap" ? { seconds: 0.35, wet: 0.2 } : { seconds: 0.9, wet: 0.4 };
  return level(soften(addStadium(scene, room), 8500), loudness, { fade: 0.3 });
};

/** name → () => stereo scene */
export const crowdClips = (voices) => ({
  bed_low: () => bed(voices, { seed: "low", seconds: 17, talkers: 95, cheers: 4 }),
  bed_high: () =>
    bed(voices, {
      seed: "high",
      seconds: 13,
      talkers: 170,
      cheers: 170,
      applause: 0.4,
    }),
  cheer_1: () => cheer(voices, "cheer1", false),
  cheer_2: () => cheer(voices, "cheer2", false),
  cheer_3: () => cheer(voices, "cheer3", false),
  roar_1: () => cheer(voices, "roar1", true),
  roar_2: () => cheer(voices, "roar2", true),
  applause_1: () =>
    reaction(voices, {
      seed: "applause1",
      seconds: 5.5,
      kinds: { cheer: { count: 30, when: burst(2.5, 1) } },
      applause: { people: 45, envelope: swell(0.6, 2.4, 1.2), gain: 5 },
      loudness: -19,
    }),
  applause_2: () =>
    reaction(voices, {
      seed: "applause2",
      seconds: 4.5,
      kinds: { cheer: { count: 18, when: burst(2, 1) } },
      applause: { people: 36, envelope: swell(0.5, 1.6, 1), gain: 5 },
      loudness: -20,
    }),
  groan_1: () =>
    sigh(voices, "groan", "groan1", {
      seconds: 3.2,
      count: 330,
      spread: 0.45,
      lift: 0.95,
      loudness: -18,
    }),
  groan_2: () =>
    sigh(voices, "groan", "groan2", {
      seconds: 2.8,
      count: 260,
      spread: 0.6,
      lift: 0.92,
      loudness: -19,
    }),
  gasp_1: () =>
    sigh(voices, "gasp", "gasp1", {
      seconds: 2,
      count: 300,
      spread: 0.22,
      lift: 1.05,
      loudness: -19,
    }),
  gasp_2: () =>
    sigh(voices, "gasp", "gasp2", {
      seconds: 2,
      count: 260,
      spread: 0.3,
      lift: 1.08,
      loudness: -20,
    }),
  boo_1: () =>
    sigh(voices, "boo", "boo1", {
      seconds: 4.2,
      count: 330,
      spread: 1.4,
      lift: 0.93,
      loudness: -19,
    }),
  boo_2: () =>
    sigh(voices, "boo", "boo2", {
      seconds: 3.6,
      count: 260,
      spread: 1.1,
      lift: 0.95,
      loudness: -20,
    }),
  anticipate_1: () =>
    reaction(voices, {
      seed: "rise1",
      seconds: 6,
      kinds: {
        cheer: { count: 220, when: (noise) => 4.6 * Math.sqrt(noise()), lift: 1.08, gain: 0.8 },
      },
      applause: { people: 20, envelope: (t) => Math.min(1, t / 3), gain: 1.2 },
      loudness: -20,
    }),
  scatter_1: () => scattered("scatter1", 7),
  scatter_2: () => scattered("scatter2", 11),
  whistle_1: () => whistle("whistle1"),
  whistle_2: () => whistle("whistle2"),
  clap_1: () => unison(voices, "clap1", "clap"),
  clap_2: () => unison(voices, "clap2", "clap"),
  clap_3: () => unison(voices, "clap3", "clap"),
  shout_hey: () => unison(voices, "hey", "hey"),
  shout_charge: () => unison(voices, "charge", "charge"),
});

/** A few people in one row starting to clap. */
const scattered = (seed, people) => {
  const scene = createStereo(3.6);
  addApplause(scene, { seed, people, envelope: swell(0.3, 1.8, 0.7), gain: 1 });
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
