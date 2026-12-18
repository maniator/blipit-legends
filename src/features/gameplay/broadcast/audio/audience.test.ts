import { describe, expect, it } from "vitest";

import { audienceAt, audienceSamples } from "./audience";
import { arrange } from "./score";
import { SAMPLE_RATE } from "./tonewheel";

const piece = arrange({ park: "Locals", song: "break", version: 1 });
const response = piece.responses[0];
const cheer = piece.responses.find((beat) => beat.kind === "cheer")!;

describe("antiphonal crowd", () => {
  it("brings the hands together on each answer and releases them before the next call", () => {
    expect(audienceAt(piece, 0)).toBeUndefined();
    expect(audienceAt(piece, response.at - 0.1)?.clap).toBeGreaterThan(0);
    expect(audienceAt(piece, response.at)?.clap).toBe(1);
    expect(audienceAt(piece, response.at + 0.1)?.clap).toBeLessThan(1);
    expect(audienceAt(piece, cheer.at + 0.2)?.cheer).toBeGreaterThan(0.8);
    expect(audienceAt(piece, piece.seconds)).toBeUndefined();
  });

  it("delivers bounded claps between calls even on a cold offline start", () => {
    const dry = audienceSamples(piece, {});
    const samples = new Float32Array(32000 * 5).fill(0.2);
    const sound = { sampleRate: 32000, getChannelData: () => samples };
    const wet = audienceSamples(piece, { applause: sound, cheer: sound });
    for (const pcm of [dry, wet]) {
      expect(pcm.at(-1)).toBe(0);
      expect(pcm.slice(0, Math.floor(response.at * SAMPLE_RATE)).some(Boolean)).toBe(false);
      for (const { at } of piece.responses) {
        const attack = pcm.slice(Math.ceil(at * SAMPLE_RATE), Math.ceil((at + 0.12) * SAMPLE_RATE));
        expect(attack.some((v) => Math.abs(v) > 0.005)).toBe(true);
      }
      expect(pcm.reduce((m, n) => Math.max(m, Math.abs(n)), 0)).toBeLessThan(0.9);
    }
    expect(dry[Math.floor((response.at + 0.37) * SAMPLE_RATE)]).toBe(0);
    expect(wet.some((v, i) => v !== dry[i])).toBe(true);
  });
});
