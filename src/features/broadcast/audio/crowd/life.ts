import type { ClipLibrary, ClipName } from "../clips";
import { createRest, VOICE_REST } from "../rest";
import type { Sounding } from "../sounding";
import { createNoise } from "../variety";

/**
 * What fills the time between pitches in a real park: a vendor working the aisle, someone
 * shouting encouragement, a whistle, one row starting to clap.
 */
export interface StadiumLife {
  setExcitement(level: number): void;
  setRunning(running: boolean): void;
  /** Drops what is being heard and what was planned. */
  skip(seconds: number): void;
}

export interface StadiumLifeOptions {
  ctx: BaseAudioContext;
  clips: ClipLibrary;
  output: AudioNode;
  seed: string;
  sounding: Sounding;
  /** Seconds planned at a time; offline rendering plans everything at once. */
  chunkSeconds?: number;
}

interface Kind {
  takes: readonly ClipName[];
  gain: number;
  /** Chance relative to the others when the park is calm, and when it is buzzing. */
  calm: number;
  lively: number;
}

/** People with something to say, who must not say it again soon, and sounds that say nothing. */
const VOICES: readonly Kind[] = [
  { takes: ["vendor_1", "vendor_2", "vendor_3", "vendor_4"], gain: 0.6, calm: 4, lively: 1 },
  {
    takes: ["fan_1", "fan_2", "fan_3", "fan_4", "fan_5", "fan_6", "fan_7", "fan_8"],
    gain: 0.6,
    calm: 4,
    lively: 5,
  },
];
const SOUNDS: readonly Kind[] = [
  { takes: ["scatter_1", "scatter_2"], gain: 0.7, calm: 2, lively: 4 },
  { takes: ["whistle_1", "whistle_2"], gain: 0.4, calm: 1, lively: 2 },
];
/** Seconds before the same clapping or whistle is heard again, never quite at the same speed. */
const SOUND_REST = 40;
const SHADE = 0.08;
const CHUNK = 12;
/** Seconds between moments, calm and lively, before variation. */
const PACE = { calm: 4.2, lively: 2.4 };

interface Moment {
  name: ClipName;
  gain: number;
  rate: number;
}

export const createStadiumLife = (options: StadiumLifeOptions): StadiumLife => {
  const { ctx, clips, output, seed, sounding, chunkSeconds = CHUNK } = options;
  const noise = createNoise(`${seed}|life`);
  let excitement = 0.25;
  let prompt: ConstantSourceNode | null = null;
  let next = 0;

  const weightOf = ({ calm, lively }: Kind): number => calm + (lively - calm) * excitement;
  const totalOf = (kinds: readonly Kind[]): number =>
    kinds.reduce((sum, kind) => sum + weightOf(kind), 0);
  const chooseKind = (kinds: readonly Kind[]): Kind => {
    let point = noise() * totalOf(kinds);
    return kinds.find((kind) => (point -= weightOf(kind)) < 0) ?? kinds[0];
  };

  /**
   * Takes turns through all recordings of a group, evenly spread over the time each of them rests,
   * so that nobody has to be silent for minutes after everybody has been heard.
   */
  const createGroup = (kinds: readonly Kind[], seconds: number, shade: number) => {
    const rest = createRest(seconds);
    const spacing = seconds / kinds.reduce((sum, { takes }) => sum + takes.length, 0);
    let due = 0;
    const from = ({ takes, gain }: Kind, when: number): Moment | null => {
      const first = Math.floor(noise() * takes.length);
      const ready = [...takes.slice(first), ...takes.slice(0, first)].filter((name) =>
        clips.get(name),
      );
      const name = rest.take(ready, when);
      if (!name) return null;
      due = when + spacing * (0.7 + noise() * 0.6);
      return { name, gain, rate: 1 + (noise() * 2 - 1) * shade };
    };
    return {
      take: (when: number): Moment | null => {
        if (when < due) return null;
        const kind = chooseKind(kinds);
        const others = kinds.filter((other) => other !== kind);
        return [kind, ...others].reduce<Moment | null>((got, k) => got ?? from(k, when), null);
      },
      forgetAfter: (now: number): void => {
        rest.forgetAfter(now);
        due = Math.min(due, now + spacing * 0.7);
      },
    };
  };
  const voices = createGroup(VOICES, VOICE_REST, 0);
  const sounds = createGroup(SOUNDS, SOUND_REST, SHADE);

  const playMoment = (when: number): void => {
    const speaks = noise() * (totalOf(VOICES) + totalOf(SOUNDS)) < totalOf(VOICES);
    const [first, second] = speaks ? [voices, sounds] : [sounds, voices];
    const moment = first.take(when) ?? second.take(when);
    const buffer = moment && clips.get(moment.name);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = moment.rate;
    const seat = ctx.createStereoPanner();
    seat.pan.value = noise() * 1.6 - 0.8;
    seat.connect(output);
    const gain = moment.gain * (0.5 + noise() * 0.5);
    sounding.start(source, { gain, destination: seat, when, onEnd: () => seat.disconnect() });
  };

  // Planned on the audio clock, so pausing freezes it and background tabs keep it.
  const plan = (): void => {
    const until = ctx.currentTime + chunkSeconds;
    next = Math.max(next, ctx.currentTime + 1);
    while (next < until) {
      playMoment(next);
      next += (PACE.calm + (PACE.lively - PACE.calm) * excitement) * (0.6 + noise() * 0.9);
    }
    const timer = ctx.createConstantSource();
    timer.onended = () => {
      if (prompt === timer) plan();
    };
    timer.start();
    timer.stop(until);
    prompt = timer;
  };

  const skip = (seconds: number): void => {
    sounding.flush(seconds);
    voices.forgetAfter(ctx.currentTime);
    sounds.forgetAfter(ctx.currentTime);
    next = 0;
  };

  return {
    skip,
    setExcitement: (level) => {
      excitement = Math.max(0, Math.min(1, level));
    },
    setRunning: (running) => {
      if (running && !prompt) plan();
      if (running || !prompt) return;
      const timer = prompt;
      prompt = null;
      timer.stop();
      skip(0.3);
    },
  };
};
