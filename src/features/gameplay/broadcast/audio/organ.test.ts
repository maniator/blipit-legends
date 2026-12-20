import { afterEach, describe, expect, it, vi } from "vitest";

import type { AudioGraph } from "./mixer";
import { BallparkOrgan } from "./organ";
import { OrganBook } from "./score";

function setup() {
  const node = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
  const trim = {
    gain: { value: 1, setTargetAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const graph = {
    musicGain: { name: "organ" },
    answerGain: { name: "crowd" },
    context: {
      currentTime: 0,
      createGain: () => trim,
      createBufferSource: () => node,
      createBuffer: vi.fn((_channels: number, n: number, sr: number) => ({
        duration: n / sr,
        getChannelData: () => new Float32Array(n),
      })),
    },
  };
  return {
    node,
    trim,
    context: graph.context,
    graph: graph as unknown as AudioGraph,
    organ: new BallparkOrgan(),
  };
}

describe("ballpark organ", () => {
  const cue = { song: "stretch", key: "7th", park: "Comets", elapsed: 0 } as const;

  it("seeks on resume, never layers sources and does not continue after skip", () => {
    const { node, graph, organ, context } = setup();
    expect(organ.follow(graph, { cue })).toBeCloseTo(9.648);
    organ.follow(graph, { cue: { ...cue, elapsed: 0.2 } });
    expect(node.start).toHaveBeenCalledOnce();
    organ.silence();
    organ.follow(graph, { cue: { ...cue, elapsed: 4.824 } });
    expect(node.start.mock.calls[1][1]).toBeCloseTo(4.824);
    expect(context.createBuffer).toHaveBeenCalledOnce();
    organ.silence();
    expect(organ.follow(graph, { cue: { ...cue, elapsed: 9.647 } })).toBe(0);
    expect(node.start).toHaveBeenCalledTimes(2);
    expect(node.stop).toHaveBeenCalledTimes(2);
  });

  it("switches to the new event even when both are entrances and fails quietly on allocation error", () => {
    const { node, graph, organ, context } = setup();
    const entry = { ...cue, song: "entrance" } as const;
    organ.follow(graph, { cue: entry });
    organ.follow(graph, { cue: { ...entry, key: "next" } });
    expect(node.stop).toHaveBeenCalledOnce();
    expect(node.start).toHaveBeenCalledTimes(2);
    context.createBuffer.mockImplementationOnce(() => {
      throw new Error("no space");
    });
    expect(organ.follow(graph, { cue })).toBe(0);
    expect(organ.follow(graph, { cue })).toBe(0);
    expect(context.createBuffer).toHaveBeenCalledTimes(3);
    expect(node.stop).toHaveBeenCalledTimes(2);
  });

  it("plays a separate crowd track on the same beat, and drops just that track on crowd mute", () => {
    const { graph, node, organ, context, trim } = setup();
    const book = new OrganBook();
    for (let i = 1; i <= 18; i++) {
      const next = { ...cue, song: "break", key: "inning" + i } as const;
      const piece = book.choose(next);
      organ.follow(graph, { cue: next, crowd: {} });
      if (!piece.responses.length) continue;
      expect(trim.connect.mock.calls.at(-1)?.[0]).toBe(graph.answerGain);
      context.currentTime = piece.responses[0].at;
      expect(organ.audience(graph)?.clap).toBe(1);
      node.stop.mockClear();
      organ.muteAudience();
      expect(node.stop).toHaveBeenCalledOnce();
      expect(organ.active).toBe(true);
      organ.silence();
      expect(organ.audience(graph)).toBeUndefined();
      expect(organ.active).toBe(false);
      return;
    }
    throw new Error("No audience answer in eighteen inning changes");
  });
});

describe("Classic inning responses", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function inning(occupiedUntil: number, crowd = true) {
    vi.useFakeTimers();
    const state = setup();
    const { context, graph, organ } = state;
    // Break version 5 has stops at 1.76 and 5.28 seconds.
    const speechPending = () => context.currentTime < occupiedUntil;
    const cue = { song: "break", key: "half", park: "Park5", elapsed: 0, speechPending } as const;
    const seconds = organ.follow(graph, { cue, crowd: crowd ? {} : undefined });
    expect(seconds).toBeCloseTo(7.04);
    function advance(now: number) {
      const delta = Math.round((now - context.currentTime) * 1000);
      context.currentTime = now;
      vi.advanceTimersByTime(delta);
    }
    return { ...state, cue, advance };
  }

  it.each([4.2, 5.167])("brings the crowd back after a %s second exchange", (until) => {
    const { advance, trim, node, graph } = inning(until);
    advance(1.76);
    expect(trim.connect.mock.calls.map(([gain]) => gain)).toEqual([
      graph.musicGain,
      graph.musicGain,
    ]);
    advance(5.28);
    expect(trim.connect.mock.calls.at(-1)?.[0]).toBe(graph.answerGain);
    expect(node.start.mock.calls.at(-1)?.[1]).toBeCloseTo(5.28);
  });

  it("restores both answers when a queued call finishes before the first stop", () => {
    const { advance, trim, node, graph } = inning(1.25);
    advance(1.76);
    expect(trim.connect.mock.calls.at(-1)?.[0]).toBe(graph.answerGain);
    expect(node.start.mock.calls.at(-1)?.[1]).toBeCloseTo(1.76);
    advance(5.28);
    expect(node.start).toHaveBeenCalledTimes(2);
  });

  it("keeps a two-part call clear all the way through the last bar", () => {
    const { advance, trim, graph } = inning(7.1);
    advance(1.76);
    advance(5.28);
    expect(trim.connect).toHaveBeenCalledTimes(3);
    expect(trim.connect).not.toHaveBeenCalledWith(graph.answerGain);
  });

  it("keeps both answers when quiet and does not start a muted crowd", () => {
    const quiet = inning(0);
    expect(quiet.trim.connect).toHaveBeenCalledWith(quiet.graph.answerGain);
    const muted = inning(4.2, false);
    muted.advance(5.28);
    expect(muted.node.start).toHaveBeenCalledOnce();
  });

  it.each(["muteAudience", "silence"] as const)("cancels a pending response on %s", (action) => {
    const { organ, node, advance } = inning(4.2);
    advance(1.76);
    organ[action]();
    advance(5.28);
    expect(node.start).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not let a late answer cross into a different play", () => {
    const { organ, graph, node, advance, cue } = inning(4.2);
    advance(1.76);
    organ.follow(graph, { cue: { ...cue, key: "next", song: "entrance" } });
    expect(node.stop).toHaveBeenCalledTimes(2);
    advance(5.28);
    expect(node.start).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });
});
