import { addSound, addStadium, addThrong, createNoise, createStereo, level, RATE } from "./dsp.mjs";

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
  const hz = 900 + noise() * 1500;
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

const bed = (voices, { seed, seconds, talkers, cheers, throng, applause = 0 }) => {
  const scene = createStereo(seconds);
  const wrap = scene[0].length;
  const anywhere = (noise) => noise() * seconds;
  addPeople(scene, voices.chatter, {
    seed: `${seed}t`,
    count: talkers,
    when: anywhere,
    wrap,
    near: 0.06,
  });
  addPeople(scene, voices.cheer, {
    seed: `${seed}c`,
    count: cheers,
    when: anywhere,
    wrap,
    near: 0.02,
    gain: 0.5,
  });
  voices.vendor.forEach((voice, i) => {
    const at = ((i + 0.3) * seconds) / voices.vendor.length;
    addSound(scene, voice, { at, gain: 0.35, pan: i % 2 ? 0.6 : -0.6, distance: 0.55, wrap });
  });
  if (applause) addApplause(scene, { seed, people: 14, envelope: () => 0.7, gain: applause, wrap });
  addThrong(scene, { seed, gain: throng, envelope: () => 1 });
  return withMargins(level(addStadium(scene, { wrap: true }), -25));
};

const reaction = (voices, spec) => {
  const { seed, seconds, kinds, throng, envelope, applause, loudness, brightness } = spec;
  const scene = createStereo(seconds);
  for (const [kind, options] of Object.entries(kinds)) {
    addPeople(scene, voices[kind], { seed: `${seed}${kind}`, ...options });
  }
  if (applause) addApplause(scene, { seed, ...applause });
  addThrong(scene, { seed, gain: throng, envelope, brightness });
  return level(addStadium(scene), loudness, { fade: Math.min(1, seconds * 0.25) });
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
    throng: big ? 0.9 : 0.5,
    brightness: big ? 1.5 : 1.2,
    envelope: big ? swell(0.35, 4.2, 1.9) : swell(0.25, 1.1, 1.1),
    applause: {
      people: big ? 110 : 80,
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
    throng: options.throng,
    brightness: options.brightness,
    envelope: swell(0.2, options.spread, 0.6),
    loudness: options.loudness,
  });

/** Many hands or throats on one beat. */
const unison = (voices, seed, kind) => {
  const noise = createNoise(seed);
  const scene = createStereo(kind === "clap" ? 1 : 1.9);
  for (let i = 0; i < (kind === "clap" ? 220 : 260); i++) {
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
  return level(addStadium(scene, { seconds: 1.1, wet: 0.45 }), loudness, { fade: 0.3 });
};

/** name → () => stereo scene */
export const crowdClips = (voices) => ({
  bed_low: () => bed(voices, { seed: "low", seconds: 17, talkers: 210, cheers: 4, throng: 0.1 }),
  bed_high: () =>
    bed(voices, {
      seed: "high",
      seconds: 13,
      talkers: 330,
      cheers: 130,
      throng: 0.35,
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
      throng: 0.04,
      envelope: swell(0.4, 2, 1),
      applause: { people: 150, envelope: swell(0.6, 2.4, 1.2), gain: 3 },
      loudness: -19,
    }),
  applause_2: () =>
    reaction(voices, {
      seed: "applause2",
      seconds: 4.5,
      kinds: { cheer: { count: 18, when: burst(2, 1) } },
      throng: 0.04,
      envelope: swell(0.4, 1.5, 0.9),
      applause: { people: 110, envelope: swell(0.5, 1.6, 1), gain: 3 },
      loudness: -20,
    }),
  groan_1: () =>
    sigh(voices, "groan", "groan1", {
      seconds: 3.2,
      count: 330,
      spread: 0.45,
      lift: 0.95,
      throng: 0.18,
      brightness: 0.4,
      loudness: -18,
    }),
  groan_2: () =>
    sigh(voices, "groan", "groan2", {
      seconds: 2.8,
      count: 260,
      spread: 0.6,
      lift: 0.92,
      throng: 0.15,
      brightness: 0.4,
      loudness: -19,
    }),
  gasp_1: () =>
    sigh(voices, "gasp", "gasp1", {
      seconds: 2,
      count: 300,
      spread: 0.22,
      lift: 1.05,
      throng: 0.14,
      brightness: 0.7,
      loudness: -19,
    }),
  gasp_2: () =>
    sigh(voices, "gasp", "gasp2", {
      seconds: 2,
      count: 260,
      spread: 0.3,
      lift: 1.08,
      throng: 0.12,
      brightness: 0.7,
      loudness: -20,
    }),
  boo_1: () =>
    sigh(voices, "boo", "boo1", {
      seconds: 4.2,
      count: 330,
      spread: 1.4,
      lift: 0.93,
      throng: 0.12,
      brightness: 0.3,
      loudness: -19,
    }),
  boo_2: () =>
    sigh(voices, "boo", "boo2", {
      seconds: 3.6,
      count: 260,
      spread: 1.1,
      lift: 0.95,
      throng: 0.1,
      brightness: 0.3,
      loudness: -20,
    }),
  anticipate_1: () =>
    reaction(voices, {
      seed: "rise1",
      seconds: 6,
      throng: 0.55,
      brightness: 1.1,
      envelope: (t) => Math.min(1, (t / 3.6) ** 1.6) * Math.exp(-Math.max(0, t - 4.2)),
      kinds: {
        cheer: { count: 220, when: (noise) => 4.6 * Math.sqrt(noise()), lift: 1.08, gain: 0.8 },
      },
      applause: { people: 60, envelope: (t) => Math.min(1, t / 3), gain: 1.2 },
      loudness: -20,
    }),
  clap_1: () => unison(voices, "clap1", "clap"),
  clap_2: () => unison(voices, "clap2", "clap"),
  clap_3: () => unison(voices, "clap3", "clap"),
  shout_hey: () => unison(voices, "hey", "hey"),
  shout_charge: () => unison(voices, "charge", "charge"),
});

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
