import type { CrowdReaction } from "@feat/broadcast/timeline/types";

import type { ClipLibrary, ClipName } from "../clips";
import type { Sounding } from "../sounding";
import type { Stage } from "../stage";
import { createBed } from "./bed";
import { planReaction } from "./reactions";

export interface CrowdPlayer {
  setExcitement(level: number): void;
  react(reaction: CrowdReaction, intensity: number, favors: 0 | 1 | null): void;
  /** The whole park clapping along on these beats. */
  clap(beats: readonly number[], sounding: Sounding): void;
  shout(kind: "hey" | "charge", when: number, sounding: Sounding): void;
  /** The seventh-inning singalong; `seconds` is how much of the song there is time for. */
  sing(when: number, seconds: number, sounding: Sounding): void;
  /** Drops any lingering swell at once. */
  calm(): void;
  setAudible(audible: boolean): void;
  /** Call when more clips have arrived. */
  refresh(): void;
  dispose(): void;
}

export interface CrowdPlayerOptions {
  ctx: BaseAudioContext;
  clips: ClipLibrary;
  output: AudioNode;
  stage: Stage;
  sounding: Sounding;
}

/** Home supporters fill the first-base side, visitors a corner behind third. */
const SECTION_X = { home: 0.25, visitors: -0.7 };
/** Seconds of the recording before its first sung beat; see singalong in crowd.mjs. */
const SONG_LEAD = 0.15;
const CLAPS: readonly ClipName[] = ["clap_1", "clap_2", "clap_3", "clap_4", "clap_5", "clap_6"];
/** Where the crowd's hands meet in a clap clip; matches CLAP_AT in crowd.mjs. */
export const CLAP_LEAD = 0.13;
const CLAP_GAIN = 0.75;
/** A crowd pushes and drags around the beat, and leans on some claps more than others. */
const CLAP_FEEL = [0, 0.011, -0.007, 0.016, 0.004, -0.01, 0.008] as const;
const CLAP_WEIGHT = [1, 0.8, 0.95, 0.72, 0.88] as const;
/** It takes a few beats for everyone to join in. */
const CLAPS_TO_JOIN = 6;

export const createCrowdPlayer = (options: CrowdPlayerOptions): CrowdPlayer => {
  const { ctx, clips, output, stage, sounding } = options;
  const bed = createBed(ctx, clips, output);
  const counts = new Map<string, number>();
  let audible = true;

  /** Alternates takes and shades the speed, so the same cheer is never heard twice running. */
  const playTake = (
    takes: readonly ClipName[],
    settings: { gain: number; pan?: number; when?: number; target?: Sounding },
  ): void => {
    const { gain, pan = 0, when, target = sounding } = settings;
    const count = counts.get(takes[0]) ?? 0;
    counts.set(takes[0], count + 1);
    const arrived = takes.flatMap((take) => clips.get(take) ?? []);
    if (!audible || !arrived.length) return;
    const source = ctx.createBufferSource();
    source.buffer = arrived[count % arrived.length];
    source.playbackRate.value = [1, 0.96, 1.03, 0.985, 1.015][count % 5];
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(output);
    target.start(source, { gain, destination: panner, when, onEnd: () => panner.disconnect() });
  };

  return {
    setExcitement: bed.setExcitement,
    calm: bed.calm,
    react: (reaction, intensity, favors) => {
      const { voices, lift } = planReaction(reaction, intensity, favors);
      voices.forEach(({ takes, gain, section }) =>
        playTake(takes, { gain, pan: stage.panToward(SECTION_X[section]) }),
      );
      if (audible) bed.lift(lift);
    },
    clap: (beats, target) =>
      beats.forEach((beat, i) => {
        const joined = Math.min(1, 0.45 + (0.55 * i) / CLAPS_TO_JOIN);
        const weight = CLAP_WEIGHT[i % CLAP_WEIGHT.length];
        const when = beat - CLAP_LEAD + CLAP_FEEL[i % CLAP_FEEL.length];
        playTake(CLAPS, {
          gain: CLAP_GAIN * joined * weight,
          when: Math.max(ctx.currentTime, when),
          target,
        });
      }),
    shout: (kind, when, target) => playTake([`shout_${kind}`], { gain: 0.9, when, target }),
    sing: (when, seconds, target) => {
      const buffer = clips.get("singalong");
      if (!audible || !buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const start = when - SONG_LEAD;
      const level = target.start(source, { gain: 1, destination: output, when: start });
      const end = when + seconds;
      level.gain.setTargetAtTime(0, end, 0.15);
    },
    setAudible: (next) => {
      audible = next;
      bed.setRunning(next);
    },
    refresh: () => bed.setRunning(audible),
    dispose: () => bed.setRunning(false),
  };
};
