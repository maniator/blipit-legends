import { describe, expect, it, vi } from "vitest";

import type { AudioGraph } from "./mixer";
import { BallparkOrgan, organSamples } from "./organ";

describe("ballpark organ", () => {
  it.each(["celebration", "entertainment", "stretch"] as const)(
    "plays an original bounded %s part in time at both speeds",
    (song) => {
      const pcm = organSamples(song, 1);
      const slow = organSamples(song, 9000 / 6500);
      expect(slow.length / pcm.length).toBeCloseTo(9000 / 6500, 4);
      expect(pcm.length / 22050).toBeLessThan(
        song === "stretch" ? 9.72 : song === "entertainment" ? 2.53 : 3.15,
      );
      expect(pcm[0]).toBe(0);
      expect(pcm.at(-1)).toBe(0);
      expect(pcm.reduce((m, n) => Math.max(m, Math.abs(n)), 0)).toBeLessThan(0.98);
      expect(pcm.reduce((s, n) => s + n * n, 0) / pcm.length).toBeGreaterThan(0.01);
    },
  );

  it("seeks on resume and never layers multiple organ sources or continues after skip", () => {
    const node = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    const graph = {
      context: {
        createBufferSource: () => node,
        createBuffer: (_channels: number, n: number, sr: number) => ({
          duration: n / sr,
          getChannelData: () => new Float32Array(n),
        }),
      },
    } as unknown as AudioGraph;
    const organ = new BallparkOrgan();
    const phase = { kind: "changeover", phase: "stretch", progress: 0 } as const;
    organ.follow(graph, phase, 6500);
    organ.follow(graph, { ...phase, progress: 0.2 }, 6500);
    expect(node.start).toHaveBeenCalledOnce();
    organ.silence();
    organ.follow(graph, { ...phase, progress: 0.5 }, 6500);
    expect(node.start.mock.calls[1][1]).toBeCloseTo(4.824);
    organ.follow(graph, undefined);
    organ.follow(graph, phase, 150);
    expect(node.start).toHaveBeenCalledTimes(2);
    expect(node.stop).toHaveBeenCalledTimes(2);
  });
});
