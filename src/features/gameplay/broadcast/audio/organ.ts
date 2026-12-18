import type { FieldTransitionCue } from "../model/types";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { type AudioGraph, type Source, start, stop } from "./mixer";

type Song = "stretch" | "entertainment" | "celebration";
// Original ballpark organ parts. Each bar has six eighth notes followed by a
// bass note and a pair of offbeat chord tones. Zero sustains the prior note.
const bars: Record<Song, number[][]> = {
  stretch: [
    [67, 0, 72, 76, 0, 79, 48, 60, 64],
    [81, 0, 79, 76, 0, 72, 53, 60, 69],
    [74, 0, 77, 81, 0, 79, 50, 62, 65],
    [74, 0, 0, 71, 72, 74, 43, 59, 65],
    [76, 0, 79, 84, 0, 83, 48, 60, 64],
    [81, 0, 79, 77, 0, 76, 53, 60, 69],
    [74, 76, 77, 79, 0, 71, 43, 59, 65],
    [72, 0, 0, 0, 0, 0, 48, 60, 64],
  ],
  entertainment: [
    [64, 67, 72, 0, 71, 69, 48, 60, 64],
    [67, 0, 76, 72, 0, 0, 43, 59, 62],
  ],
  celebration: [
    [60, 0, 64, 67, 72, 0, 48, 60, 64],
    [76, 79, 84, 0, 0, 0, 48, 64, 67],
  ],
};

const rate = 22050;
const beat = { stretch: 0.201, entertainment: 0.207, celebration: 0.24 };

/** A small periodic table models the fundamental, octave, twelfth and two
 * drawbars. Shape each key separately, including a quiet rotary-speaker wobble. */
export function organSamples(song: Song, scale: number) {
  const part = bars[song];
  const step = beat[song] * rate * scale;
  const samples = new Float32Array(Math.ceil(part.length * 6 * step));
  const wave = Float32Array.from({ length: 2048 }, (_, i) => {
    const p = (Math.PI * i) / 1024;
    return (
      Math.sin(p) +
      0.38 * Math.sin(p * 2) +
      0.25 * Math.sin(p * 3) +
      0.12 * Math.sin(p * 4) +
      0.07 * Math.sin(p * 6)
    );
  });
  const note = (midi: number, at: number, beats: number, gain: number) => {
    const begin = Math.round(at * step);
    const size = Math.floor(step * beats);
    const pitch = (440 * 2 ** ((midi - 69) / 12) * wave.length) / rate;
    let phase = 0;
    for (let i = 0; i < size; i++) {
      const spin = Math.sin((i + begin) * ((2 * Math.PI * 5.7) / rate));
      phase += pitch * (1 + 0.0018 * spin);
      const touch = Math.min(1, i / 240, (size - i) / 1100);
      samples[begin + i] += wave[Math.floor(phase) & 2047] * gain * touch * (0.93 + 0.07 * spin);
    }
  };
  part.forEach((bar, j) => {
    const at = j * 6;
    note(bar[6], at, 2.75, 0.145);
    note(bar[6] + 7, at + 3, 2.8, 0.105);
    for (const tick of [2, 4]) {
      note(bar[7], at + tick, 1.36, 0.075);
      note(bar[8], at + tick, 1.36, 0.075);
    }
    for (let k = 0; k < 6; k++) {
      if (!bar[k]) continue;
      let end = k + 1;
      while (end < 6 && !bar[end]) end++;
      note(bar[k], at + k, end - k - 0.05, 0.29);
    }
  });
  return samples;
}

/** The visual clock owns transport. Rejoining a paused or unmuted break
 * seeks to the visible beat. Nothing is scheduled past the cut. */
export class BallparkOrgan {
  private source: Source | null = null;
  private buffer?: AudioBuffer;
  private song?: Song;
  private speed?: number;

  silence() {
    stop(this.source);
    this.source = null;
  }

  follow(graph: AudioGraph, cue?: FieldTransitionCue, speed = 0) {
    const song = cue?.phase;
    if (
      !cue ||
      (song !== "stretch" && song !== "entertainment" && song !== "celebration") ||
      speed < BROADCAST_REALISTIC_PACE_MS ||
      !graph.context.createBuffer
    )
      return this.silence();
    if (song !== this.song || speed !== this.speed || !this.buffer) {
      this.silence();
      const pcm = organSamples(song, speed / BROADCAST_REALISTIC_PACE_MS);
      this.buffer = graph.context.createBuffer(1, pcm.length, rate);
      this.buffer.getChannelData(0).set(pcm);
      this.speed = speed;
      this.song = song;
    }
    if (this.source || cue.progress >= 0.98) return;
    this.source = start(graph.context, this.buffer, {
      gain: graph.ambienceGain,
      offset: cue.progress * this.buffer.duration,
    });
  }
}
