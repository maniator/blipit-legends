import type { AudioChannel } from "./types";
import { createNoise } from "./variety";

/** Signal path shared by every sound: channel faders, hall, ducking and the safety limiter. */
export interface Mixer {
  /** Dry entry points, one per channel. */
  readonly inputs: Record<AudioChannel, AudioNode>;
  /** Music through the public-address horns. */
  readonly organInput: AudioNode;
  setVolume(channel: AudioChannel, volume: number): void;
  /** Somebody sitting in the crowd hears more of it than a broadcast lets through. */
  setAmongCrowd(among: boolean): void;
  /** Crowd and music step back for a voice from elsewhere. */
  setDucked(ducked: boolean): void;
  setMasterOpen(open: boolean, seconds: number): void;
  dispose(): void;
}

const CHANNELS: readonly AudioChannel[] = ["booth", "crowd", "effects", "music", "pa"];
/** Balance between channels when every fader is at 1. */
const TRIM: Record<AudioChannel, number> = {
  booth: 1,
  crowd: 0.8,
  effects: 0.95,
  music: 0.46,
  pa: 1.05,
};
/** How far each bed drops while the announcers talk. */
const DUCK = { crowd: 0.42, music: 0.62 };
const DUCK_SECONDS = 0.15;
/** And while the stadium announcer does, who has a whole park to talk over. */
const HUSH = 0.55;
/** When and where the announcer's voice comes back from the other side of the park. */
const FAR_DECKS = [
  { seconds: 0.13, loudness: 0.42, side: -0.7 },
  { seconds: 0.27, loudness: 0.3, side: 0.75 },
];
const AMONG_CROWD = 1.5;
const CEILING = 0.96;
/** Brings a full scene with announcers to about −16 LUFS. */
const OUTPUT_LEVEL = 1.55;
const LIMIT_THRESHOLD = -9;
const LIMIT_RATIO = 12;

const shaper = (
  ctx: BaseAudioContext,
  points: number,
  shape: (x: number) => number,
): WaveShaperNode => {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) curve[i] = shape((2 * i) / (points - 1) - 1);
  const node = ctx.createWaveShaper();
  node.curve = curve;
  return node;
};

const filter = (
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  hz: number,
  q = 0,
): BiquadFilterNode => {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = hz;
  node.Q.value = q;
  return node;
};

/** Open-air grandstand: a few hard slaps off the decks, then a dark diffuse tail. */
const createHallImpulse = (ctx: BaseAudioContext, seconds: number): AudioBuffer => {
  const length = Math.ceil(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const noise = createNoise(`hall|${channel}`);
    const data = buffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const darkness = 0.35 - 0.27 * t;
      smooth += (noise() * 2 - 1 - smooth) * darkness;
      const onset = Math.min(1, i / (0.03 * ctx.sampleRate));
      data[i] = smooth * onset * Math.exp(-6.2 * t);
    }
    [0.061, 0.118, 0.193].forEach((at, i) => {
      const index = Math.floor((at + channel * 0.007) * ctx.sampleRate);
      if (index < length) data[index] += 0.9 / (i + 1);
    });
  }
  return buffer;
};

export const createMixer = (ctx: BaseAudioContext, hallSeconds: number): Mixer => {
  const gain = (value: number): GainNode => {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  };

  const master = gain(1);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = LIMIT_THRESHOLD;
  limiter.knee.value = 4;
  limiter.ratio.value = LIMIT_RATIO;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.18;
  // The node adds make-up gain by itself; give most of it back.
  const makeup = -LIMIT_THRESHOLD * (1 - 1 / LIMIT_RATIO) * 0.6;
  const trim = gain(OUTPUT_LEVEL * 10 ** (-makeup / 20));
  const ceiling = shaper(ctx, 4097, (x) => {
    const size = Math.abs(x);
    const knee = 0.8;
    if (size <= knee) return x;
    return Math.sign(x) * (knee + (CEILING - knee) * Math.tanh((size - knee) / (CEILING - knee)));
  });
  master.connect(limiter).connect(trim).connect(ceiling).connect(ctx.destination);

  const faders = Object.fromEntries(
    CHANNELS.map((channel) => {
      const fader = gain(TRIM[channel]);
      fader.connect(master);
      return [channel, fader];
    }),
  ) as Record<AudioChannel, GainNode>;

  const crowdDuck = gain(1);
  const crowdNear = gain(1);
  crowdDuck.connect(crowdNear).connect(faders.crowd);
  const musicDuck = gain(1);
  musicDuck.connect(faders.music);

  // Side-chain built from ordinary nodes, so it freezes with the clock and needs no timers.
  const listen = (source: AudioNode, targets: readonly (readonly [GainNode, number])[]): void => {
    const envelope = filter(ctx, "lowpass", 3, -6);
    const depth = shaper(ctx, 8193, (x) => -Math.min(1, Math.max(0, x - 0.003) / 0.03));
    source
      .connect(shaper(ctx, 1025, Math.abs))
      .connect(envelope)
      .connect(depth);
    targets.forEach(([target, amount]) => depth.connect(gain(amount)).connect(target.gain));
  };
  listen(faders.booth, [
    [crowdDuck, DUCK.crowd],
    [musicDuck, DUCK.music],
  ]);
  listen(faders.pa, [[crowdDuck, HUSH]]);

  const horns = (destination: AudioNode, dry: number, wet: number): AudioNode => {
    const input = filter(ctx, "highpass", 95);
    const presence = filter(ctx, "peaking", 1900, 0.8);
    presence.gain.value = 3;
    const top = filter(ctx, "lowpass", 6800);
    const hall = ctx.createConvolver();
    hall.buffer = createHallImpulse(ctx, hallSeconds);
    input.connect(presence).connect(top);
    top.connect(gain(dry)).connect(destination);
    top.connect(hall).connect(gain(wet)).connect(destination);
    return input;
  };
  const organInput = horns(musicDuck, 0.8, 0.5);

  /**
   * The stadium announcer. The booth is close, dry and full-range, so this is everything it is
   * not: small overdriven horns with no lows or highs, repeated late from the far decks.
   */
  const loudspeakers = (destination: AudioNode): AudioNode => {
    const input = filter(ctx, "highpass", 320);
    const honk = filter(ctx, "peaking", 1500, 1);
    honk.gain.value = 5;
    const horn = filter(ctx, "lowpass", 3800);
    const hall = ctx.createConvolver();
    hall.buffer = createHallImpulse(ctx, hallSeconds);
    input
      .connect(filter(ctx, "highpass", 260))
      .connect(honk)
      .connect(shaper(ctx, 1025, (x) => Math.tanh(2.2 * x) / 2.2))
      .connect(horn);
    horn.connect(gain(0.75)).connect(destination);
    horn.connect(hall).connect(gain(0.6)).connect(destination);
    for (const { seconds, loudness, side } of FAR_DECKS) {
      const delay = ctx.createDelay(1);
      delay.delayTime.value = seconds;
      const place = ctx.createStereoPanner();
      place.pan.value = side;
      horn
        .connect(delay)
        .connect(filter(ctx, "lowpass", 2200))
        .connect(gain(loudness))
        .connect(place)
        .connect(destination);
    }
    return input;
  };

  return {
    organInput,
    inputs: {
      booth: faders.booth,
      crowd: crowdDuck,
      effects: faders.effects,
      music: musicDuck,
      pa: loudspeakers(faders.pa),
    },
    setVolume: (channel, volume) => {
      const target = Math.max(0, Math.min(1, volume)) * TRIM[channel];
      faders[channel].gain.setTargetAtTime(target, ctx.currentTime, 0.02);
    },
    setAmongCrowd: (among) =>
      void crowdNear.gain.setTargetAtTime(among ? AMONG_CROWD : 1, ctx.currentTime, 0.1),
    setDucked: (ducked) => {
      crowdDuck.gain.setTargetAtTime(ducked ? 1 - DUCK.crowd : 1, ctx.currentTime, DUCK_SECONDS);
      musicDuck.gain.setTargetAtTime(ducked ? 1 - DUCK.music : 1, ctx.currentTime, DUCK_SECONDS);
    },
    setMasterOpen: (open, seconds) => {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(open ? 1 : 0, now, seconds / 4);
    },
    dispose: () => ceiling.disconnect(),
  };
};
