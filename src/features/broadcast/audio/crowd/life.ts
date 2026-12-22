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
  /** People with something to say, who must not say it again soon. */
  speaks?: true;
}

const KINDS: readonly Kind[] = [
  {
    takes: ["vendor_1", "vendor_2", "vendor_3", "vendor_4"],
    gain: 0.6,
    calm: 4,
    lively: 1,
    speaks: true,
  },
  {
    takes: ["fan_1", "fan_2", "fan_3", "fan_4", "fan_5", "fan_6", "fan_7", "fan_8"],
    gain: 0.6,
    calm: 4,
    lively: 5,
    speaks: true,
  },
  { takes: ["scatter_1", "scatter_2"], gain: 0.7, calm: 2, lively: 4 },
  { takes: ["whistle_1", "whistle_2"], gain: 0.4, calm: 1, lively: 2 },
];
const VOICES = KINDS.flatMap(({ takes, speaks }) => (speaks ? takes : []));
const CHUNK = 12;
/** Seconds between moments, calm and lively, before variation. */
const PACE = { calm: 4.2, lively: 2.4 };

export const createStadiumLife = (options: StadiumLifeOptions): StadiumLife => {
  const { ctx, clips, output, seed, sounding, chunkSeconds = CHUNK } = options;
  const noise = createNoise(`${seed}|life`);
  const turns = new Map<Kind, number>();
  const rest = createRest();
  /** When the next voice may be heard. */
  let voiceDue = 0;
  let excitement = 0.25;
  let prompt: ConstantSourceNode | null = null;
  let next = 0;

  /** Spread out, so that nobody has to be silent for minutes after everybody has spoken. */
  const voiceAt = (kind: Kind, when: number): ClipName | null => {
    if (when < voiceDue) return null;
    const first = Math.floor(noise() * kind.takes.length);
    const takes = [...kind.takes.slice(first), ...kind.takes.slice(0, first)];
    const name = rest.take(takes, when) ?? rest.take(VOICES, when);
    if (name) voiceDue = when + (VOICE_REST / VOICES.length) * (0.7 + noise() * 0.6);
    return name;
  };

  const chooseKind = (): Kind => {
    const weights = KINDS.map(({ calm, lively }) => calm + (lively - calm) * excitement);
    let point = noise() * weights.reduce((sum, weight) => sum + weight, 0);
    return KINDS.find((_, i) => (point -= weights[i]) < 0) ?? KINDS[0];
  };

  const inTurn = (kind: Kind): ClipName => {
    const turn = turns.get(kind) ?? Math.floor(noise() * kind.takes.length);
    turns.set(kind, turn + 1);
    return kind.takes[turn % kind.takes.length];
  };

  const playMoment = (when: number): void => {
    const kind = chooseKind();
    const name = kind.speaks ? voiceAt(kind, when) : inTurn(kind);
    const buffer = name && clips.get(name);
    const pan = noise() * 1.6 - 0.8;
    const gain = kind.gain * (0.5 + noise() * 0.5);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const seat = ctx.createStereoPanner();
    seat.pan.value = pan;
    seat.connect(output);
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

  return {
    setExcitement: (level) => {
      excitement = Math.max(0, Math.min(1, level));
    },
    setRunning: (running) => {
      if (running && !prompt) plan();
      if (running || !prompt) return;
      const timer = prompt;
      prompt = null;
      timer.stop();
      sounding.flush(0.3);
    },
  };
};
