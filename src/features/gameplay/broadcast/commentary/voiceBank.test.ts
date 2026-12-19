import { createFreshGameState } from "@feat/gameplay/context/initialState";
import {
  callFlight,
  cancelAnnouncements,
  cancelFlight,
  isAnnouncementPlaying,
  isSpeechPending,
  setAnnouncementVolume,
  speakCommentary,
} from "@feat/gameplay/utils/announce";
import { statSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { prepareOpening } from "./intermission";
import { prepareLiveReads } from "./liveCalls";
import { localBanks } from "./localBanks";
import { installNeuralRenderer, prepareNeuralExchange } from "./neural";
import { isPerformance, performanceText } from "./performance";
import { setActivePairing } from "./personalities";
import { buildCommentary } from "./plan";
import type { CommentaryPlan } from "./types";
import { availableClip, getBoothStatus, openBooth, playClip, playSamples } from "./voiceBank";
import { BOOTH_BYTES, BOOTH_CLIPS } from "./voiceIndex";

const makeSource = () => ({
  buffer: null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  onended: null as (() => void) | null,
});
const nodes: ReturnType<typeof makeSource>[] = [];
const mono = new Float32Array(4800);
const gain = { value: 0 };
const speaker = {
  type: "",
  frequency: { value: 0 },
  Q: { value: 0 },
  connect: vi.fn(),
  disconnect: vi.fn(),
};
const close = vi.fn(async () => {});
const packEnd = Math.max(...Object.values(BOOTH_CLIPS).map(([start, length]) => start + length));
const decode = vi.fn(async () => ({ duration: packEnd + 0.1 }));
const request = vi.fn(async (_url: string, _options: RequestInit) => ({
  ok: true,
  arrayBuffer: async () => new ArrayBuffer(BOOTH_BYTES),
}));
const resume = vi.fn(async () => {});
let state: AudioContextState = "running";
const fallback = vi.mocked(window.speechSynthesis.speak);
const play: CommentaryPlan = {
  call: "Full count.",
  analysis: "Two out.",
  recordings: { call: "full", analysis: "moving" },
  delayMs: 250,
  energy: "normal",
};
const flush = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
let dispose: () => void;

async function openPair(pair: keyof typeof localBanks) {
  const { bytes, clips } = localBanks[pair];
  const end = Math.max(...Object.values(clips).map(([start, length]) => start + length));
  request.mockResolvedValueOnce({ ok: true, arrayBuffer: async () => new ArrayBuffer(bytes) });
  decode.mockResolvedValueOnce({ duration: end + 0.1 });
  setActivePairing(pair);
  dispose = openBooth({ neural: true, pair });
  await flush();
  return clips;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  state = "running";
  nodes.length = 0;
  setAnnouncementVolume(1);
  vi.stubGlobal("fetch", request);
  vi.stubGlobal(
    "AudioContext",
    class {
      destination = {};
      get state() {
        return state;
      }
      close = close;
      resume = resume;
      createGain = () => ({ gain, connect: vi.fn() });
      createBiquadFilter = () => speaker;
      createBuffer = () => ({ duration: 0.2, getChannelData: () => mono });
      decodeAudioData = decode;
      createBufferSource() {
        const node = makeSource();
        nodes.push(node);
        return node;
      }
    },
  );
});
afterEach(() => {
  setActivePairing("classic");
  cancelAnnouncements();
  dispose?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("matches every cue sheet to its shipped MP3 and keeps the directed takes separate", () => {
  const banks = { booth: { bytes: BOOTH_BYTES, clips: BOOTH_CLIPS }, ...localBanks };
  for (const [name, { bytes, clips }] of Object.entries(banks)) {
    expect(statSync(`public/broadcast/voices/v1/${name}.mp3`).size).toBe(bytes);
    expect(Object.keys(clips)).toEqual(expect.arrayContaining(Object.keys(performanceText)));
    let end = 0;
    for (const [start, length] of Object.values(clips)) {
      expect(start).toBeGreaterThanOrEqual(end);
      expect(length).toBeGreaterThan(0);
      end = start + length;
    }
  }
});

it.each(["classic", "alternate"] as const)(
  "loads only %s and never crosses hosts at a deadline",
  async (pair) => {
    const clips = await openPair(pair);
    expect(Object.keys(clips)).toEqual([
      ...Object.keys(BOOTH_CLIPS),
      "through",
      "comingHome",
      "tagUp",
    ]);
    expect(clips.grant[1] + clips.tess[1] + 0.21).toBeLessThan(6.9);
    expect(request).toHaveBeenCalledExactlyOnceWith(
      "/broadcast/voices/v1/" + pair + ".mp3",
      expect.anything(),
    );
    expect(getBoothStatus()).toBe("ready");
    expect(availableClip("stay", clips.stay[1] - 0.01)).toBeUndefined();
    expect(availableClip("stay", clips.stay[1] + 0.01)).toBe("stay");
    const directed = Object.keys(performanceText).filter(isPerformance);
    for (const key of [
      "grant",
      "tess",
      "strike02",
      "doublePlay",
      "stretchTalk",
      ...directed,
    ] as const) {
      const cancel = playClip(key, 0.5, vi.fn());
      expect(nodes.at(-1)?.start).toHaveBeenCalledWith(0, ...clips[key]);
      cancel?.();
    }
    setActivePairing(pair === "classic" ? "alternate" : "classic");
    expect(playClip("grant", 1, vi.fn())).toBeUndefined();
  },
);

it.each(["classic", "alternate"] as const)(
  "reserves the %s worker for the outcome and plays only the observed live cue",
  async (pair) => {
    const clips = await openPair(pair);
    const render = vi.fn(async () => ({ samples: mono, sampleRate: 24000 }));
    const uninstall = installNeuralRenderer(render);
    const before = createFreshGameState(["A", "B"]);
    before.inning = 9;
    before.baseLayout = [1, 1, 0];
    const clear = prepareLiveReads({
      before,
      after: before,
      sequence: 22,
      outcome: { kind: "single", contact: "ground" },
    });
    try {
      await flush();
      expect(render).not.toHaveBeenCalled();
      expect(nodes).toHaveLength(0);
      expect(clips.through[1]).toBeLessThan(2.1);
      expect(clips.comingHome[1]).toBeLessThan(1.75);
      callFlight("through");
      expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, ...clips.through);
      expect(isSpeechPending()).toBe(false);
      callFlight("comingHome");
      expect(nodes).toHaveLength(1);
      nodes[0].onended?.();
      callFlight("comingHome");
      expect(nodes[1].start).toHaveBeenCalledExactlyOnceWith(0, ...clips.comingHome);
      cancelFlight();
      expect(nodes[1].stop).toHaveBeenCalledOnce();
      expect(fallback).not.toHaveBeenCalled();
    } finally {
      clear();
      uninstall();
    }
  },
);

it.each(["classic", "alternate"] as const)(
  "uses a short %s tag-up observation and yields to the scoring call",
  async (pair) => {
    const clips = await openPair(pair);
    expect(clips.tagUp[1]).toBeLessThan(1.7);
    callFlight("tagUp");
    expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, ...clips.tagUp);
    expect(isSpeechPending()).toBe(false);
    speakCommentary({ call: "We're tied at two.", energy: "excited", delayMs: 0 });
    expect(nodes[0].stop).toHaveBeenCalledOnce();
    expect(fallback).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ text: "We're tied at two." }),
    );
  },
);

it.each(["studio", "device", "offline"])(
  "keeps the live text available to the %s fallback without borrowing another booth",
  async (mode) => {
    const channel = { voice: "", level: 1 };
    try {
      if (mode === "device") {
        await openPair("alternate");
        setAnnouncementVolume(1, { lead: { ...channel, voice: "selected" }, analyst: channel });
      } else {
        if (mode === "offline") request.mockRejectedValueOnce(new Error("offline"));
        dispose = openBooth({ neural: mode === "offline" });
        await flush();
      }
      callFlight("comingHome");
      expect(nodes).toHaveLength(0);
      expect(fallback).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ text: "He's coming home!" }),
      );
    } finally {
      setAnnouncementVolume(1, { lead: channel, analyst: channel });
    }
  },
);

it("isolates the stadium speaker from the booth and disconnects it on cancellation", async () => {
  dispose = openBooth();
  await flush();
  const cancel = playClip("full", 0.5, vi.fn(), true);
  expect(nodes[0].connect).toHaveBeenCalledWith(speaker);
  expect(speaker.type).toBe("bandpass");
  cancel?.();
  expect(speaker.disconnect).toHaveBeenCalledOnce();
  const end = playClip("moving", 0.5, vi.fn());
  expect(nodes[1].connect).not.toHaveBeenCalledWith(speaker);
  end?.();
});

it.each(["classic", "alternate"] as const)(
  "opens the %s walk-off on cue, leaves a crowd beat, then reads the name and score once",
  async (pair) => {
    const clips = await openPair(pair);
    const render = vi.fn(async () => ({
      samples: new Float32Array(mono.length).fill(0.2),
      sampleRate: 24000,
    }));
    const uninstall = installNeuralRenderer(render);
    const channel = { voice: "", level: 1 };
    const detail = "Alvarez wins it for Riverside, three to two.";
    const winner: CommentaryPlan = {
      call: "A walk-off home run for Alvarez!",
      recordings: { call: "walkOffHomer", detail },
      delayMs: 450,
      energy: "excited",
      handoffMs: 810,
    };
    try {
      prepareNeuralExchange(winner, { lead: channel, analyst: channel });
      await flush();
      expect(render).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ text: detail, role: "analyst" }),
      );
      speakCommentary(winner);
      vi.advanceTimersByTime(449);
      expect(nodes).toHaveLength(0);
      vi.advanceTimersByTime(1);
      expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, ...clips.walkOffHomer);
      nodes[0].onended?.();
      vi.advanceTimersByTime(809);
      expect(nodes).toHaveLength(1);
      vi.advanceTimersByTime(1);
      expect(nodes[1].start).toHaveBeenCalledExactlyOnceWith(0, 0, 0.2);
      nodes[1].onended?.();
      expect(isSpeechPending()).toBe(false);
      expect(fallback).not.toHaveBeenCalled();
    } finally {
      uninstall();
    }
  },
);

it("keeps the Studio punch line ahead of the device name and score", async () => {
  dispose = openBooth();
  await flush();
  const detail = "Moreno puts Riverside ahead, three to two.";
  speakCommentary({
    call: "Moreno hits a home run!",
    recordings: { call: "bigHomer", detail },
    delayMs: 0,
    handoffMs: 640,
    energy: "excited",
  });
  expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, ...BOOTH_CLIPS.bigHomer);
  nodes[0].onended?.();
  vi.advanceTimersByTime(639);
  expect(fallback).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(fallback).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: detail }));
});

it.each([
  ["walkOff", "A walk-off single for Victor Alvarez! Riverside, three to two!", 525],
  ["walkOffHomer", "A two-run homer for Victor Alvarez! Riverside, four to two!", 319],
  ["bigHomer", "A two-run homer for Bryce Long. We're tied at three.", 466],
] as const)(
  "keeps a late %s reply on the local mic inside the original exchange",
  async (call, detail, wait) => {
    const clips = await openPair("classic");
    const job = Promise.withResolvers<{ samples: Float32Array<ArrayBuffer>; sampleRate: number }>();
    const uninstall = installNeuralRenderer(() => job.promise);
    const channel = { voice: "", level: 1 };
    const plan: CommentaryPlan = {
      call: "Home run!",
      recordings: { call, detail, analysis: call === "bigHomer" ? "tied" : undefined },
      energy: "excited",
      handoffMs: call === "bigHomer" ? 610 : 840,
      exchangeMs: call === "walkOff" ? undefined : 9900,
      delayMs: 0,
    };
    try {
      prepareNeuralExchange(plan, { lead: channel, analyst: channel });
      speakCommentary(plan);
      expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, ...clips[call]);
      await vi.advanceTimersByTimeAsync(clips[call][1] * 1000);
      nodes[0].onended?.();
      await vi.advanceTimersByTimeAsync(plan.handoffMs! + wait);
      expect(fallback).not.toHaveBeenCalled();
      expect(nodes).toHaveLength(1);
      job.resolve({ samples: new Float32Array(mono.length).fill(0.2), sampleRate: 24000 });
      await flush();
      expect(nodes[1].start).toHaveBeenCalledExactlyOnceWith(0, 0, 0.2);
      nodes[1].onended?.();
      expect(isSpeechPending()).toBe(false);
    } finally {
      uninstall();
    }
  },
);

it("leaves the worker free for the first PA name when both opening clips are ready", async () => {
  await openPair("classic");
  const render = vi.fn(async () => ({ samples: new Float32Array(4800), sampleRate: 24000 }));
  const uninstall = installNeuralRenderer(render);
  try {
    const release = prepareOpening();
    expect(render).not.toHaveBeenCalled();
    release();
  } finally {
    uninstall();
  }
});

it("mixes a neural reply with brief floating-point peaks above full scale", async () => {
  await openPair("classic");
  const samples = new Float32Array(mono.length).fill(0.08);
  samples[1200] = -1.201;
  samples[1700] = 0.6;
  const uninstall = installNeuralRenderer(async () => ({ samples, sampleRate: 24000 }));
  const channel = { voice: "", level: 1 };
  const reply = {
    call: "Victor Alvarez is oh for three today.",
    energy: "calm",
    delayMs: 0,
  } as const;
  try {
    prepareNeuralExchange(reply, { lead: channel, analyst: channel });
    await flush();
    speakCommentary(reply);
    expect(fallback).not.toHaveBeenCalled();
    expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, 0, 0.2);
    expect(mono[1200]).toBeCloseTo(-0.7);
    expect(mono[1700]).toBeCloseTo(0.35);
  } finally {
    uninstall();
  }
});

it("covers a pitchless intentional walk immediately while preparing the named result", async () => {
  const clips = await openPair("classic");
  const before = createFreshGameState(["a", "b"], ["Lakewood", "Riverside"]);
  before.inning = 7;
  before.outs = 2;
  before.score = [2, 1];
  before.baseLayout = [0, 1, 1];
  before.lineupOrder = [["batter"], ["other"]];
  before.playerOverrides = [{ batter: { nickname: "Emilio Romero" } }, {}];
  const render = vi.fn(async () => ({
    samples: new Float32Array(mono.length).fill(0.12),
    sampleRate: 24000,
  }));
  const uninstall = installNeuralRenderer(render);
  const channel = { voice: "", level: 1 };
  try {
    const plan = buildCommentary(
      [
        {
          before,
          after: { ...before, baseLayout: [1, 1, 1] },
          outcome: { kind: "walk", intentional: true },
          sequence: 1,
        },
      ],
      { speed: 6500, directedBreak: true, recorded: true },
    )!;
    prepareNeuralExchange(plan, { lead: channel, analyst: channel });
    speakCommentary({ ...plan, delayMs: 0 });
    expect(nodes[0]?.start).toHaveBeenCalledExactlyOnceWith(0, ...clips.intentionalWalk);
    expect(render).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        role: "analyst",
        text: expect.stringMatching(/Emilio Romero.*bases.*Lakewood/i),
      }),
    );
    await flush();
    nodes[0].onended?.();
    vi.advanceTimersByTime(plan.handoffMs!);
    expect(nodes[1].start).toHaveBeenCalledExactlyOnceWith(0, 0, 0.2);
    nodes[1].onended?.();
    expect(isSpeechPending()).toBe(false);
    expect(fallback).not.toHaveBeenCalled();
  } finally {
    uninstall();
  }
});

it("uses one same-origin pack and sequences the two voices after reveal", async () => {
  dispose = openBooth();
  expect(request).toHaveBeenCalledExactlyOnceWith(
    "/broadcast/voices/v1/booth.mp3",
    expect.anything(),
  );
  expect(getBoothStatus()).toBe("loading");
  await flush();
  expect(getBoothStatus()).toBe("ready");
  speakCommentary(play);
  expect(isSpeechPending()).toBe(true);
  expect(isAnnouncementPlaying()).toBe(false);
  vi.advanceTimersByTime(250);
  expect(isAnnouncementPlaying()).toBe(true);
  expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, ...BOOTH_CLIPS.full);
  nodes[0].onended?.();
  vi.advanceTimersByTime(259);
  expect(isSpeechPending()).toBe(true);
  expect(isAnnouncementPlaying()).toBe(false);
  expect(nodes).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(nodes[1].start).toHaveBeenCalledExactlyOnceWith(0, ...BOOTH_CLIPS.moving);
  nodes[1].onended?.();
  expect(isSpeechPending()).toBe(false);
  expect(fallback).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it("ignores callbacks after cancellation and updates a playing clip's gain", async () => {
  dispose = openBooth();
  await flush();
  speakCommentary(play);
  vi.advanceTimersByTime(250);
  const late = nodes[0].onended;
  setAnnouncementVolume(0.5);
  expect(gain.value).toBeCloseTo(0.41);
  setAnnouncementVolume(0);
  expect(nodes[0].stop).toHaveBeenCalledOnce();
  late?.();
  vi.advanceTimersByTime(300);
  expect(isSpeechPending()).toBe(false);
  expect(nodes).toHaveLength(1);
});

it("aborts on opt-out and discards even an already-resolved response", async () => {
  dispose = openBooth();
  const signal = request.mock.calls[0][1].signal;
  dispose();
  await flush();
  expect(signal?.aborted).toBe(true);
  expect(getBoothStatus()).toBe("off");
  expect(close).toHaveBeenCalledOnce();
  expect(decode).not.toHaveBeenCalled();
});

it("falls back immediately if a gesture is needed and retries on pointer input", async () => {
  state = "suspended";
  dispose = openBooth();
  await flush();
  expect(getBoothStatus()).toBe("gesture");
  speakCommentary(play);
  vi.advanceTimersByTime(250);
  expect(fallback).toHaveBeenCalledOnce();
  document.dispatchEvent(new Event("pointerdown"));
  expect(resume).toHaveBeenCalledTimes(2);
  expect(nodes).toHaveLength(0);
});

it("does not mark a partial decode ready even if the opening call can play", async () => {
  decode.mockResolvedValueOnce({ duration: packEnd - 0.01 });
  dispose = openBooth();
  await flush();
  expect(getBoothStatus()).toBe("unavailable");
  expect(nodes).toHaveLength(0);
});

it("falls back when the audio cannot be decoded", async () => {
  decode.mockRejectedValueOnce(new Error("invalid media"));
  dispose = openBooth();
  await flush();
  expect(getBoothStatus()).toBe("unavailable");
  speakCommentary(play);
  vi.advanceTimersByTime(250);
  expect(fallback).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

it("keeps the neural mixer available when only the optional studio file is missing", async () => {
  request.mockRejectedValueOnce(new Error("offline"));
  dispose = openBooth({ neural: true });
  await flush();
  expect(getBoothStatus()).toBe("local");
  expect(playClip("full", 0.5, vi.fn())).toBeUndefined();
  const stop = playSamples(
    { samples: new Float32Array(4800).fill(0.1), sampleRate: 24000 },
    { volume: 1, done: vi.fn() },
  );
  expect(nodes[0].start).toHaveBeenCalledOnce();
  stop?.();
});

it("retains the 7.6-second watchdog on stalled Web Audio", async () => {
  dispose = openBooth();
  await flush();
  speakCommentary(play);
  vi.advanceTimersByTime(7849);
  expect(isSpeechPending()).toBe(true);
  vi.advanceTimersByTime(1);
  expect(isSpeechPending()).toBe(false);
  expect(nodes[0].stop).toHaveBeenCalledOnce();
});

it("keeps locally prepared names silent until reveal and uses the same gain and cancellation", async () => {
  dispose = openBooth();
  const render = vi.fn(async () => ({
    samples: new Float32Array(4800).fill(0.5),
    sampleRate: 24000,
  }));
  const uninstall = installNeuralRenderer(render);
  const channels = { lead: { voice: "", level: 0.5 }, analyst: { voice: "", level: 0.25 } };
  try {
    setAnnouncementVolume(0.8, channels);
    prepareNeuralExchange(play, channels);
    await flush();
    expect(render).toHaveBeenCalledTimes(2);
    expect(nodes).toHaveLength(0);
    speakCommentary(play);
    vi.advanceTimersByTime(249);
    expect(nodes).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(nodes[0].start).toHaveBeenCalledExactlyOnceWith(0, 0, 0.2);
    expect(mono[0]).toBe(0);
    expect(mono[300]).toBeCloseTo(0.115);
    expect(mono.at(-1)).toBe(0);
    expect(gain.value).toBeCloseTo(0.8 * 0.5 * 0.82);
    nodes[0].onended?.();
    vi.advanceTimersByTime(260);
    expect(gain.value).toBeCloseTo(0.8 * 0.25 * 0.82);
    setAnnouncementVolume(0);
    expect(nodes[1].stop).toHaveBeenCalledOnce();
    expect(fallback).not.toHaveBeenCalled();
  } finally {
    uninstall();
    setAnnouncementVolume(1, { lead: { voice: "", level: 1 }, analyst: { voice: "", level: 1 } });
  }
});
