import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { broadcastProgressAtElapsed, sampleBroadcastPlay } from "../model";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { setFloatingWindow } from "../pip/visibility";
import { CueDirector } from "../renderer/cueDirector";
import { createBroadcastAudio } from "./index";
import { homeCelebration } from "./reaction";
import { OrganBook } from "./score";

const makeSource = () => ({
  buffer: null,
  loop: false,
  onended: null as (() => void) | null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
});

const makeGain = () => {
  const gain = {
    value: 1,
    cancelScheduledValues: vi.fn(),
    setTargetAtTime: vi.fn((value: number) => {
      gain.value = value;
    }),
  };
  return { gain, connect: vi.fn(), disconnect: vi.fn() };
};

/** Follow the real source path through any trim, channel gain and master gain. */
function outputGain(source: ReturnType<typeof makeSource>) {
  let level = 1;
  let node: ReturnType<typeof makeGain> | undefined = source.connect.mock.calls[0][0];
  while (node?.gain) {
    level *= node.gain.value;
    node = node.connect.mock.calls[0][0];
  }
  return level;
}

class AudioContextMock {
  state = "running";
  currentTime = 0;
  destination = {};
  sources: ReturnType<typeof makeSource>[] = [];
  gains: ReturnType<typeof makeGain>[] = [];
  panners: {
    pan: { value: number };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }[] = [];
  resume = vi.fn(async () => {
    this.state = "running";
  });
  suspend = vi.fn(async () => {
    this.state = "suspended";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
  decodeAudioData = vi.fn(async () => ({}));
  createGain() {
    const gain = makeGain();
    this.gains.push(gain);
    return gain;
  }
  createBufferSource() {
    const source = makeSource();
    this.sources.push(source);
    return source;
  }
  createBuffer(_channels: number, n: number, rate: number) {
    const data = new Float32Array(n);
    return { duration: n / rate, getChannelData: () => data };
  }
  createStereoPanner() {
    const panner = { pan: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() };
    this.panners.push(panner);
    return panner;
  }
}

const contexts: AudioContextMock[] = [];
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe("broadcast sound mixer", () => {
  beforeEach(() => {
    contexts.length = 0;
    vi.stubGlobal(
      "AudioContext",
      class extends AudioContextMock {
        constructor() {
          super();
          contexts.push(this);
        }
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })),
    );
    vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("doesn't load anything muted or while inactive", () => {
    const audio = createBroadcastAudio();
    audio.cue("bat");
    audio.setVolumes({ crowd: -1, ambience: -1, effects: Number.NaN });
    audio.setPaused(true);
    audio.setVolumes({ crowd: 1, ambience: 1, effects: 1 });
    expect(contexts).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
    audio.dispose();
  });

  it("lets the manual result finish without restarting beds or taking new cues", async () => {
    vi.useFakeTimers();
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 1, effects: 1 });
    await flush();
    const context = contexts[0];
    audio.cue("glove");
    audio.cue("cheer");
    audio.setPaused(true, { finishCues: true });
    const [crowd, park, impact, reaction] = context.sources;
    expect(crowd.stop).toHaveBeenCalledOnce();
    expect(park.stop).toHaveBeenCalledOnce();
    expect(impact.stop).not.toHaveBeenCalled();
    expect(reaction.stop).not.toHaveBeenCalled();
    audio.cue("bat");
    document.dispatchEvent(new Event("pointerdown"));
    expect(context.sources).toHaveLength(4);
    impact.onended?.();
    vi.advanceTimersByTime(200);
    expect(context.suspend).not.toHaveBeenCalled();
    reaction.onended?.();
    vi.advanceTimersByTime(200);
    expect(context.suspend).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    audio.dispose();
  });

  it.each(["hidden", "mute", "clear", "dispose"])(
    "interrupts the manual tail on %s",
    async (action) => {
      const audio = createBroadcastAudio();
      audio.setVolumes({ crowd: 1, ambience: 0, effects: 0 });
      await flush();
      audio.cue("cheer");
      audio.setPaused(true, { finishCues: true });
      const reaction = contexts[0].sources.at(-1)!;
      expect(reaction.stop).not.toHaveBeenCalled();
      if (action === "hidden") {
        vi.spyOn(document, "hidden", "get").mockReturnValue(true);
        document.dispatchEvent(new Event("visibilitychange"));
      } else if (action === "mute") audio.setVolumes({ crowd: 0, ambience: 0, effects: 0 });
      else if (action === "clear") audio.clearCues();
      else audio.dispose();
      expect(reaction.stop).toHaveBeenCalledOnce();
      audio.dispose();
    },
  );

  it("loads independent channels on demand and never queues effects", async () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 5, ambience: 0, effects: 0 });
    const context = contexts[0];
    expect(context.gains[0].gain.value).toBeCloseTo(0.22 * 0.94);
    expect(context.gains[1].gain.value).toBe(0);
    expect(context.gains[2].gain.value).toBe(0);
    expect(fetch).toHaveBeenCalledTimes(6);
    expect(fetch).toHaveBeenCalledWith("/broadcast/audio/v1/crowd.mp3", expect.anything());
    await flush();
    expect(context.sources).toHaveLength(1);
    const crowd = context.sources[0];
    expect(crowd.loop).toBe(true);
    expect(crowd.start).toHaveBeenCalledOnce();

    audio.setVolumes({ crowd: 0.5, ambience: 0.5, effects: 0.5 });
    expect(context.gains[0].gain.value).toBeCloseTo(0.11 * 0.94);
    expect(context.gains[1].gain.value).toBeCloseTo(0.06);
    expect(context.gains[2].gain.value).toBeCloseTo(0.2);
    expect(fetch).toHaveBeenCalledTimes(17);
    expect(fetch).toHaveBeenCalledWith("/broadcast/audio/v1/backstop.mp3", expect.anything());
    audio.cue("bat"); // Not decoded yet: no backlog.
    await flush();
    expect(context.sources).toHaveLength(2);

    audio.cue("bat");
    expect(context.sources).toHaveLength(3);
    audio.cue("run"); // Footsteps must not cut off an impact.
    expect(context.sources).toHaveLength(3);
    audio.cue("glove");
    expect(context.sources[2].stop).toHaveBeenCalledOnce();
    expect(context.sources).toHaveLength(4);
    context.sources[3].onended?.();
    expect(context.sources[3].disconnect).toHaveBeenCalledOnce();
    audio.cue("cheer");
    expect(context.sources).toHaveLength(5);
    audio.cue("groan");
    expect(context.sources[4].stop).toHaveBeenCalledOnce();
    audio.setVolumes({ crowd: 0, ambience: 0.5, effects: 0.5 });
    expect(crowd.stop).toHaveBeenCalledOnce();
    expect(context.sources[1].stop).not.toHaveBeenCalled();
    expect(context.sources[5].stop).toHaveBeenCalledOnce();
    audio.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });

  it("separates field voices from impact effects and mutes an active source immediately", async () => {
    let speaking = false;
    const audio = createBroadcastAudio({ isCommentaryPending: () => speaking });
    audio.setVolumes({ crowd: 0, ambience: 1, effects: 1 });
    await flush();
    const context = contexts[0];
    audio.cue("park");
    expect(context.sources[1].connect).toHaveBeenCalledWith(context.gains[1]);
    audio.cue("strike");
    expect(context.sources).toHaveLength(2);
    context.sources[1].onended?.();
    audio.cue("glove");
    audio.cue("strike");
    expect(context.sources[2].stop).not.toHaveBeenCalled();
    audio.setVolumes({ crowd: 0, ambience: 1, effects: 0 });
    expect(context.sources[3].stop).toHaveBeenCalledOnce();
    speaking = true;
    audio.cue("dugout");
    expect(context.sources).toHaveLength(4);
    speaking = false;
    audio.cue("dugout");
    audio.clearCues();
    expect(context.sources[4].stop).toHaveBeenCalledOnce();
    expect(context.sources[0].stop).not.toHaveBeenCalled();
    audio.dispose();
  });
  it("skips recording lead-ins when the glove or bat makes contact", async () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 0, effects: 1, ambience: 0 });
    await flush();
    audio.cue("glove");
    audio.cue("bat");
    const { sources } = contexts[0];
    expect(sources[0].start).toHaveBeenCalledExactlyOnceWith(0, 0.224);
    expect(sources[1].start).toHaveBeenCalledExactlyOnceWith(0, 0.05);
    audio.dispose();
  });

  it("caches distinct, voice-free strides and times the dirt landing to the slide", async () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 0, effects: 1, ambience: 0 });
    const context = contexts[0];
    const samples = new Float32Array(1700).fill(-1);
    samples.fill(1, 342, 880);
    context.decodeAudioData.mockResolvedValue({
      duration: 1.7,
      sampleRate: 1000,
      getChannelData: () => samples,
    });
    await flush();
    const { sources, gains } = context;
    for (const stride of [2, 3, 2]) audio.cue("run", { stride });
    expect(sources[0].buffer).toBe(sources[2].buffer);
    expect(sources[1].buffer).not.toBe(sources[0].buffer);
    const tracks = sources.map(({ buffer }) =>
      (buffer as unknown as AudioBuffer).getChannelData(0),
    );
    for (const track of tracks) {
      expect(Math.min(...track)).toBe(0);
      expect(Math.max(...track)).toBeCloseTo(0.76);
      expect(track[0]).toBe(0);
      expect(track.at(-1)).toBe(0);
    }
    expect(tracks[0][315]).toBe(0);
    expect(tracks[1][315]).toBeGreaterThan(0);
    for (const slide of ["headfirst", "feet-first", "hook"] as const) audio.cue("slide", { slide });
    expect(sources.slice(3).map((s) => s.start.mock.calls[0][1])).toEqual([0.205, 0, 0]);
    expect(gains.slice(-3).map((g) => g.gain.value)).toEqual([0.56, 0.46, 0.38]);
    audio.dispose();
  });

  it.each(["result", "skip", "mute"])(
    "ducks anticipation under the booth and releases it on %s",
    async (action) => {
      const audio = createBroadcastAudio({ isCommentaryPending: () => true });
      audio.setVolumes({ crowd: 1, ambience: 0, effects: 0 });
      await flush();
      const context = contexts[0];
      audio.cue("anticipation");
      const [, swell] = context.sources;
      expect(context.gains[3].gain.value).toBeCloseTo(0.25 * 0.35);
      context.currentTime = 1;
      if (action === "result") audio.cue("cheer", { celebration: "rally" });
      else if (action === "skip") audio.clearCues();
      else audio.setVolumes({ crowd: 0, ambience: 0, effects: 0 });
      if (action === "mute") expect(swell.stop).toHaveBeenCalledExactlyOnceWith();
      else {
        const trim = swell.connect.mock.calls[0][0] as ReturnType<typeof makeGain>;
        expect(trim.gain.setTargetAtTime).toHaveBeenCalledWith(0, 1, 0.014);
        expect(swell.stop).toHaveBeenCalledExactlyOnceWith(1.07);
      }
      audio.dispose();
    },
  );

  it("crossfades a walk-off under speech, finishes the result and cancels both sources on mute", async () => {
    const audio = createBroadcastAudio({ isCommentaryPending: () => true });
    audio.setVolumes({ crowd: 1, ambience: 0, effects: 0 });
    await flush();
    const context = contexts[0];
    context.currentTime = 7;
    audio.cue("cheer");
    expect(context.sources).toHaveLength(2);
    const ordinary = context.gains[3].gain.value;
    audio.cue("cheer", { celebration: "walk-off" });
    const [, prior, fans, park] = context.sources;
    expect(prior.stop).toHaveBeenCalledOnce();
    expect(fans.start).toHaveBeenCalledExactlyOnceWith(0, 0);
    expect(park.start).toHaveBeenCalledExactlyOnceWith(9, 0);
    const near = fans.connect.mock.calls[0][0] as ReturnType<typeof makeGain>;
    const far = park.connect.mock.calls[0][0] as ReturnType<typeof makeGain>;
    expect(near.gain.setTargetAtTime).toHaveBeenCalledWith(0, 9, 0.55);
    expect(far.gain.setTargetAtTime).toHaveBeenCalledWith(1, 9, 0.55);
    expect(context.gains[3].gain.value).toBeGreaterThan(ordinary);
    expect(context.gains[3].gain.value).toBeLessThan(0.25);
    audio.setPaused(true, { finishCues: true });
    expect(park.stop).not.toHaveBeenCalled();
    expect(fans.stop).not.toHaveBeenCalled();
    audio.setVolumes({ crowd: 0, ambience: 0, effects: 0 });
    expect(park.stop).toHaveBeenCalledOnce();
    expect(fans.stop).toHaveBeenCalledOnce();
    expect(context.suspend).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it("gives the home team a shorter roar for a late tie or lead, never an insurance run", async () => {
    const home: Parameters<typeof homeCelebration>[0] = {
      inning: 8,
      atBat: 1,
      gameOver: false,
      score: [2, 1],
    };
    const tied: typeof home = { ...home, score: [2, 2] };
    const lead: typeof home = { ...home, score: [2, 3] };
    const rally = homeCelebration(home, tied);
    expect(rally).toBe("rally");
    expect(homeCelebration(tied, lead)).toBe("rally");
    expect(homeCelebration(lead, { ...lead, score: [2, 4] })).toBeUndefined();
    expect(homeCelebration({ ...home, inning: 5 }, tied)).toBeUndefined();
    expect(homeCelebration({ ...home, atBat: 0 }, tied)).toBeUndefined();
    expect(homeCelebration(home, home)).toBeUndefined();
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 0, effects: 0 });
    await flush();
    audio.cue("cheer", { celebration: rally });
    const [, fans, park] = contexts[0].sources;
    expect(park.start).toHaveBeenCalledExactlyOnceWith(1.12, 1.85);
    audio.clearCues();
    expect(park.stop).toHaveBeenCalledOnce();
    expect(fans.stop).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it("smoothly ducks every channel during speech and restores when finished", async () => {
    vi.useFakeTimers();
    let speech = false;
    const audio = createBroadcastAudio({ isCommentaryPending: () => speech });
    audio.setVolumes({ crowd: 1, ambience: 1, effects: 1, music: 1 });
    await flush();
    const gains = contexts[0].gains;
    const before = gains.map(({ gain }) => gain.value);
    speech = true;
    vi.advanceTimersByTime(200);
    expect(gains.map(({ gain }) => gain.value)).toEqual([
      before[0] * 0.28,
      before[1] * 0.25,
      before[2] * 0.45,
      before[3] * 0.35,
      before[4] * 0.24,
      before[5] * 0.86,
      before[6],
    ]);
    speech = false;
    vi.advanceTimersByTime(200);
    expect(gains.map(({ gain }) => gain.value)).toEqual(before);
    audio.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rotates the room response without repeating a close roar on consecutive outs", async () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, effects: 0, ambience: 0 });
    await flush();
    const context = contexts[0];
    const starts: number[] = [];
    const levels: number[] = [];
    for (let i = 0; i < 7; i++) {
      context.currentTime += 2;
      audio.cue("applause", { strength: 0.7 });
      const source = context.sources.at(-1)!;
      starts.push(source.start.mock.calls[0][1]);
      const trim = context.gains.at(-1)!.gain;
      expect(trim.setTargetAtTime).toHaveBeenCalledWith(
        expect.any(Number),
        context.currentTime,
        expect.any(Number),
      );
      levels.push(trim.value);
    }
    expect(new Set(starts.slice(0, 6)).size).toBe(6);
    expect(starts[6]).toBe(starts[0]);
    expect(Math.max(...starts)).toBeLessThan(2.5);
    expect(new Set(levels).size).toBeGreaterThan(3);
    expect(Math.max(...levels)).toBeLessThanOrEqual(0.7);
    expect(Math.min(...levels)).toBeGreaterThan(0.4);
    audio.dispose();
  });

  it("leaves every other fader alone and makes room for a field or umpire call", async () => {
    vi.useFakeTimers();
    const audio = createBroadcastAudio();
    const levels = { crowd: 1, ambience: 0.8, effects: 0.5 };
    audio.setVolumes(levels);
    await flush();
    const { sources, gains } = contexts[0];
    const neighbours = () => gains.slice(0, 4).map(({ gain }) => gain.value);
    const before = neighbours();
    audio.setVolumes({ ...levels, music: 1 });
    expect(neighbours()).toEqual(before);
    const full = gains[4].gain.value;
    for (const cue of ["park", "strike"] as const) {
      audio.cue(cue);
      expect(gains[4].gain.value).toBeCloseTo(full * 0.24);
      sources.at(-1)!.onended?.();
      vi.advanceTimersByTime(180);
      expect(gains[4].gain.value).toBe(full);
    }
    audio.dispose();
  });

  it("restores the postgame tune after speech and allows fader moves without truncating it", () => {
    vi.useFakeTimers();
    let speech = true;
    const audio = createBroadcastAudio({ isCommentaryPending: () => speech });
    const levels = { crowd: 0, ambience: 0, effects: 0 };
    audio.setVolumes({ ...levels, music: 1 });
    audio.music?.({ key: "win", song: "victory", park: "Home", elapsed: 0 });
    const { sources, gains } = contexts[0];
    const quiet = gains[4].gain.value;
    audio.setPaused(true, { finishCues: true });
    speech = false;
    vi.advanceTimersByTime(200);
    expect(gains[4].gain.value).toBeGreaterThan(quiet);
    const full = gains[4].gain.value;
    audio.setVolumes({ ...levels, music: 0.5 });
    expect(gains[4].gain.value).toBeCloseTo(full / 2);
    expect(sources[0].stop).not.toHaveBeenCalled();
    audio.setVolumes({ ...levels, music: 0 });
    expect(sources[0].stop).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it("releases the organ softly on an early cut without fading other channels", () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 0, ambience: 0, effects: 0, music: 0.8 });
    audio.music?.({ key: "first", song: "entrance", park: "Home", elapsed: 0 });
    const context = contexts[0];
    context.currentTime = 0.47;
    const trim = context.gains.at(-1)!;
    audio.music?.();
    expect(trim.gain.setTargetAtTime).toHaveBeenCalledWith(0, 0.47, expect.any(Number));
    const stopAt = context.sources[0].stop.mock.calls[0][0];
    expect(stopAt).toBeGreaterThan(0.5);
    expect(stopAt).toBeLessThan(0.58);
    expect(context.gains[4].gain.value).toBeGreaterThan(0);
    context.sources[0].onended?.();
    expect(trim.disconnect).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it("finishes a pending Classic organ fade before suspending the audio clock", () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 0, ambience: 0, effects: 0, music: 0.8 });
    audio.music?.({ key: "inning", song: "break", park: "Home", elapsed: 0 });
    const context = contexts[0];
    context.currentTime = 0.47;
    // Classic's layout cleanup runs just before the pause effect.
    audio.music?.();
    const voice = context.sources[0];
    expect(voice.stop).toHaveBeenCalledWith(0.54);
    audio.setPaused(true);
    expect(voice.stop).toHaveBeenLastCalledWith();
    expect(voice.disconnect).toHaveBeenCalledOnce();
    audio.setPaused(false);
    expect(context.sources).toHaveLength(1);
    audio.dispose();
  });

  it("plays the organ offline with every sample muted and releases it on music mute", () => {
    const audio = createBroadcastAudio();
    const cue = { key: "stretch", song: "stretch", park: "Home", elapsed: 0 } as const;
    const levels = { crowd: 0, ambience: 0, effects: 0 };
    audio.setVolumes({ ...levels, music: Number.NaN });
    expect(contexts).toHaveLength(0);
    audio.setVolumes({ ...levels, music: 0.7 });
    audio.music?.(cue);
    const { sources, gains } = contexts[0];
    expect(sources).toHaveLength(1);
    expect(sources[0].connect).toHaveBeenCalledWith(gains.at(-1));
    expect(gains.at(-1)!.connect).toHaveBeenCalledWith(gains[4]);
    expect(gains[4].gain.value).toBeGreaterThan(0);
    audio.setVolumes({ ...levels, music: 0.25 });
    expect(sources[0].stop).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    audio.setVolumes({ ...levels, ambience: 1, music: 0 });
    audio.music?.(cue);
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sources).toHaveLength(1);
    audio.dispose();
  });

  it("bounds optional source pan and strength, then releases source nodes", async () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 0, ambience: 0, effects: 1 });
    await flush();
    const context = contexts[0];
    audio.cue("bat", { pan: -9, strength: 5 });
    expect(context.panners[0].pan.value).toBe(-1);
    expect(context.gains.at(-1)?.gain.value).toBe(1);
    context.sources[0].onended?.();
    expect(context.panners[0].disconnect).toHaveBeenCalledOnce();
    expect(context.gains.at(-1)?.disconnect).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it("keeps the same organ, crowd and effects in native PiP, then suspends on hidden close", async () => {
    const audio = createBroadcastAudio();
    try {
      audio.setVolumes({ crowd: 1, ambience: 0, effects: 1, music: 0.7 });
      await flush();
      const context = contexts[0];
      const song = { key: "second", song: "entrance", park: "Home", elapsed: 0 } as const;
      audio.music?.(song);
      setFloatingWindow("video");
      vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      audio.music?.({ ...song, elapsed: 0.3 });
      audio.cue("cheer");
      expect(context.sources).toHaveLength(3);
      expect(context.sources[0].stop).not.toHaveBeenCalled();
      expect(context.sources[1].stop).not.toHaveBeenCalled();
      expect(context.suspend).not.toHaveBeenCalled();
      setFloatingWindow(null);
      expect(context.sources[0].stop).toHaveBeenCalledOnce();
      expect(context.sources[1].stop).toHaveBeenCalledOnce();
      expect(context.suspend).toHaveBeenCalledOnce();
    } finally {
      audio.dispose();
      setFloatingWindow(null);
    }
  });

  it("stops on background, resumes on visibility, and cleans up idempotently", async () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 0, effects: 1 });
    await flush();
    const context = contexts[0];
    audio.cue("cheer");
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(context.sources[0].stop).toHaveBeenCalledOnce();
    expect(context.sources[1].stop).toHaveBeenCalledOnce();
    expect(context.suspend).toHaveBeenCalledOnce();
    audio.cue("bat");
    expect(context.sources).toHaveLength(2);

    vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(context.resume).toHaveBeenCalledOnce();
    expect(context.sources).toHaveLength(3);
    audio.setPaused(true);
    expect(context.sources[2].stop).toHaveBeenCalledOnce();
    audio.setPaused(false);
    await flush();
    expect(context.sources).toHaveLength(4);
    audio.dispose();
    audio.dispose();
    document.dispatchEvent(new Event("pointerdown"));
    expect(context.close).toHaveBeenCalledOnce();
    expect(context.sources[3].disconnect).toHaveBeenCalledOnce();
  });

  it("silently ignores unavailable audio without repeatedly retrying failed assets", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false })),
    );
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 1, effects: 1 });
    await flush();
    audio.cue("bat");
    audio.setVolumes({ crowd: 0.5, ambience: 0.5, effects: 0.5 });
    expect(fetch).toHaveBeenCalledTimes(17);
    expect(contexts[0].sources).toHaveLength(0);
    audio.dispose();
  });

  it("retries cold assets once online without replaying missed cues or refetching warm ones", async () => {
    const network = { onLine: false };
    vi.stubGlobal("navigator", network);
    const request = vi.fn(async (path: string) => {
      if (!network.onLine && !path.endsWith("crowd.mp3")) throw new Error("offline");
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
    });
    vi.stubGlobal("fetch", request);
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 1, effects: 1 });
    await flush();
    audio.cue("bat");
    document.dispatchEvent(new Event("pointerdown"));
    expect(request).toHaveBeenCalledTimes(17);
    expect(contexts[0].sources).toHaveLength(1);
    network.onLine = true;
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("keydown"));
    await flush();
    expect(request).toHaveBeenCalledTimes(33);
    expect(contexts[0].sources).toHaveLength(2);
    audio.cue("bat");
    expect(contexts[0].sources).toHaveLength(3);
    audio.dispose();
    window.dispatchEvent(new Event("online"));
    expect(request).toHaveBeenCalledTimes(33);
  });

  it("defers reconnect while paused and limits failures to a single retry", async () => {
    const network = { onLine: false };
    vi.stubGlobal("navigator", network);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 0, effects: 0 });
    audio.setPaused(true);
    network.onLine = true;
    window.dispatchEvent(new Event("online"));
    // The first failed requests settle after the reconnect event.
    await flush();
    expect(fetch).toHaveBeenCalledTimes(6);
    audio.setPaused(false);
    await flush();
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("pointerdown"));
    expect(fetch).toHaveBeenCalledTimes(12);
    expect(contexts[0].sources).toHaveLength(0);
    audio.dispose();
  });

  it("waits for a user gesture after an autoplay-blocked resume", async () => {
    vi.stubGlobal(
      "AudioContext",
      class extends AudioContextMock {
        constructor() {
          super();
          this.state = "suspended";
          this.resume.mockRejectedValueOnce(
            new DOMException("Autoplay blocked", "NotAllowedError"),
          );
          contexts.push(this);
        }
      },
    );
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 0, effects: 1 });
    await flush();
    const context = contexts[0];
    expect(context.sources).toHaveLength(0);
    audio.cue("bat");
    expect(context.sources).toHaveLength(0);
    document.dispatchEvent(new Event("pointerdown"));
    await flush();
    expect(context.resume).toHaveBeenCalledTimes(2);
    // A live loop starts, not the old bat cue.
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0].loop).toBe(true);
    audio.dispose();
  });

  it("closes an incomplete audio context before loading media", () => {
    const close = vi.fn(async () => {});
    vi.stubGlobal(
      "AudioContext",
      class {
        close = close;
      },
    );
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 1, effects: 1 });
    expect(close).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
    audio.dispose();
  });

  it("is a no-op if Web Audio is unavailable", () => {
    vi.stubGlobal("AudioContext", undefined);
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 1, effects: 1 });
    audio.cue("cheer");
    audio.dispose();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("preserves the first draft's two-setting caller semantics", () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ ambience: 0.5, effects: 0 });
    expect(fetch).toHaveBeenCalledTimes(6);
    expect(contexts[0].gains[1].gain.value).toBe(0);
    audio.dispose();
  });

  it("answers consecutive visiting hits without repeating the same foreground exclamation", async () => {
    const audio = createBroadcastAudio();
    audio.setVolumes({ crowd: 1, ambience: 0, effects: 0 });
    const context = contexts[0];
    const input = new Float32Array(3000).fill(0.5);
    input.fill(-1, 900);
    context.decodeAudioData.mockResolvedValue({
      duration: 3,
      numberOfChannels: 1,
      sampleRate: 1000,
      getChannelData: () => input,
    });
    await flush();
    // The three gasp sources in the offline Classic game began at these times.
    const reactions = [164.12, 169.32, 172.8].map((time) => {
      context.currentTime = time;
      const count = context.sources.length;
      audio.cue("gasp");
      const source = context.sources[count];
      expect(source.start).toHaveBeenCalledOnce();
      expect(outputGain(source)).toBeGreaterThan(0);
      source.onended?.();
      return { buffer: source.buffer, offset: source.start.mock.calls[0][1] };
    });
    audio.dispose();
    const inhale = (reactions[0].buffer as unknown as AudioBuffer).getChannelData(0);
    expect(inhale[310]).toBeCloseTo(0.5);
    expect(Math.min(...inhale)).toBe(0);
    expect(inhale.at(-1)).toBe(0);
    for (let i = 1; i < reactions.length; i++) {
      const { buffer, offset } = reactions[i];
      if (buffer === reactions[i - 1].buffer) expect(offset).not.toBe(reactions[i - 1].offset);
    }
  });

  it("keeps the organ's clapping response audible under speech without lifting ordinary reactions", async () => {
    vi.useFakeTimers();
    let speaking = false;
    const audio = createBroadcastAudio({ isCommentaryPending: () => speaking });
    const contextLevels = { crowd: 0.67, music: 0.7, effects: 0, ambience: 0 };
    audio.setVolumes(contextLevels);
    const context = contexts[0];
    const book = new OrganBook();
    // Start on a cold recording cache. The synthesized claps must work on their own.
    for (let i = 0; i < 18; i++) {
      const cue = { song: "break", park: "ct_demo_riv", key: String(i), elapsed: 0 } as const;
      const piece = book.choose(cue);
      audio.music?.(cue);
      if (!piece.responses.length) continue;
      context.currentTime = piece.responses[0].at;
      break;
    }
    expect(audio.audience?.()?.clap).toBeCloseTo(1);
    expect(audio.audience?.()?.audible).toBe(true);
    const answer = context.sources.at(-1)!;
    await flush();
    audio.cue("groan");
    const reaction = context.sources.at(-1)!;
    const full = outputGain(answer);
    const ordinary = outputGain(reaction);
    expect(full).toBeGreaterThan(0);
    expect(ordinary).toBeGreaterThan(0);
    speaking = true;
    vi.advanceTimersByTime(200);
    expect(outputGain(reaction)).toBeCloseTo(ordinary * 0.35);
    // The old 9 dB cut masked the reply at the end of the second inning.
    expect(outputGain(answer)).toBeGreaterThanOrEqual(full * 0.7);
    audio.setVolumes({ ...contextLevels, crowd: 0 });
    expect(answer.stop).toHaveBeenCalledOnce();
    // Fans keep their visual cue with the crowd fader down.
    expect(audio.audience?.()?.clap).toBeCloseTo(1);
    expect(audio.audience?.()?.audible).toBe(false);
    audio.dispose();
  });

  it.each([2200, 6500, 9000])(
    "hears the runner on a ground single without cutting off the bat at %d ms",
    async (speed) => {
      const play = event(
        { ...game, pitchKey: 5 },
        { ...game, pitchKey: 6, baseLayout: [1, 0, 0], baseRunnerIds: ["a0", null, null] },
        { kind: "single", contact: "ground" },
      );
      const audio = createBroadcastAudio();
      audio.setVolumes({ crowd: 0, ambience: 0, effects: 1 });
      const context = contexts[0];
      // The stride bank only accepts a recording long enough to contain
      // the isolated cleat contacts. The empty default mock has none.
      context.decodeAudioData.mockResolvedValue({
        duration: 1.7,
        sampleRate: 1000,
        getChannelData: () => new Float32Array(1700).fill(0.5),
      });
      await flush();
      const director = new CueDirector();
      let impact: ReturnType<typeof makeSource> | undefined;
      let release = Infinity;
      let strides = 0;
      for (let tick = 1; ; tick++) {
        context.currentTime = tick / 60;
        const progress = broadcastProgressAtElapsed(speed, play, context.currentTime * 1000);
        if (progress >= 1) break;
        if (impact && context.currentTime >= release) impact.onended?.();
        const frame = sampleBroadcastPlay(play, progress);
        const cue = director.update({ play, frame, progress, speed, silent: false });
        if (!cue) continue;
        const sound = typeof cue === "object" ? cue.impact : cue;
        const count = context.sources.length;
        audio.cue(sound);
        if (sound === "bat") {
          impact = context.sources[count];
          // The 500.52 ms bat recording skips 50 ms of room tone.
          release = context.currentTime + 0.45052;
        }
        if (sound === "run" && context.sources.length > count) {
          expect(context.sources[count].start).toHaveBeenCalledOnce();
          expect(outputGain(context.sources[count])).toBeGreaterThan(0);
          expect(
            frame.players.some(
              (p) => p.motion === "run" && (p.role === "batter" || p.role === "runner"),
            ),
          ).toBe(true);
          strides++;
        }
      }
      audio.dispose();
      expect(impact?.stop).not.toHaveBeenCalled();
      expect(strides).toBe(1);
    },
  );
});
