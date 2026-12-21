import type { Performance } from "./arrange";
import type { Cabinet } from "./cabinet";
import { createCabinet } from "./cabinet";
import type { OrganIdentity } from "./identity";
import type { OrganVoices } from "./voices";
import { createOrganVoices } from "./voices";

/** Seconds of notes placed on the audio clock at a time. */
const CHUNK = 4;
const LEAD_IN = 1.5;
const HANDOVER = 0.12;

export interface OrganPlayer {
  play(performance: Performance, start: number, options: { bright: boolean; level: number }): void;
  /** Releases the keys over `seconds`; the hall rings on. */
  fade(seconds: number): void;
  dispose(): void;
}

interface Playing {
  gain: GainNode;
  end: number;
  stopped: boolean;
  /** Fires when the next group of notes is due. */
  prompt: ConstantSourceNode | null;
}

export interface OrganPlayerOptions {
  ctx: BaseAudioContext;
  identity: OrganIdentity;
  destination: AudioNode;
  /** Offline rendering cannot be prompted part-way, so it schedules everything at once. */
  chunkSeconds?: number;
}

export const createOrganPlayer = (options: OrganPlayerOptions): OrganPlayer => {
  const { ctx, identity, destination, chunkSeconds = CHUNK } = options;
  const cabinet: Cabinet = createCabinet(ctx, identity.registration.rotary);
  cabinet.output.connect(destination);
  const house: OrganVoices = createOrganVoices(ctx, identity.registration);
  const full: OrganVoices = createOrganVoices(ctx, identity.bright);
  let current: Playing | null = null;

  const fade = (seconds: number): void => {
    if (!current) return;
    const { gain, prompt } = current;
    const now = ctx.currentTime;
    current.stopped = true;
    prompt?.stop();
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + Math.max(0.02, seconds));
    // Keys already scheduled run into a closed gain; let go of them once it is shut.
    const release = ctx.createConstantSource();
    release.onended = () => gain.disconnect();
    release.connect(gain);
    release.offset.value = 0;
    release.start(now);
    release.stop(now + Math.max(0.02, seconds) + 0.05);
    current = null;
  };

  const play: OrganPlayer["play"] = (performance, start, { bright, level }) => {
    if (current && current.end > start) fade(HANDOVER);
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(cabinet.input);
    const voices = bright ? full : house;
    const playing: Playing = {
      gain,
      end: start + performance.duration,
      stopped: false,
      prompt: null,
    };
    current = playing;
    let next = 0;

    // Group by group, driven by the audio clock: pausing freezes it and background tabs keep it.
    const placeFrom = (from: number): void => {
      const until = from + chunkSeconds;
      while (next < performance.notes.length && performance.notes[next].at < until) {
        voices.play(performance.notes[next], start, gain);
        next += 1;
      }
      if (next >= performance.notes.length) return;
      const prompt = ctx.createConstantSource();
      prompt.offset.value = 0;
      prompt.connect(gain);
      prompt.onended = () => {
        if (!playing.stopped) placeFrom(until);
      };
      prompt.start(ctx.currentTime);
      prompt.stop(Math.max(ctx.currentTime, start + until - LEAD_IN));
      playing.prompt = prompt;
    };
    placeFrom(0);
  };

  return {
    play,
    fade,
    dispose: () => {
      fade(0);
      cabinet.dispose();
    },
  };
};
