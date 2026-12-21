import type {
  BoothLine,
  BoothRequest,
  CommentaryWriter,
  VoiceEngine,
} from "@feat/broadcast/booth/types";
import type { BoothBeat } from "@feat/broadcast/timeline/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createBoothConductor } from "./conductor";

const line = (text: string, priority = 6, speaker: BoothLine["speaker"] = "play_by_play") => ({
  text,
  priority,
  speaker,
  energy: "calm" as const,
});

/** Lines take exactly one second, on the fake clock, unless cut off or paused. */
const createFakeEngine = () => {
  const said: string[] = [];
  const cut: string[] = [];
  const prepared: string[] = [];
  let live = 0;
  let mostAtOnce = 0;
  let paused = false;
  const engine: VoiceEngine = {
    kind: "silent",
    prepare: async (l) => void prepared.push(l.text),
    speak: (l, signal) =>
      new Promise((resolve) => {
        said.push(l.text);
        mostAtOnce = Math.max(mostAtOnce, ++live);
        let left = 1000;
        const end = () => {
          clearInterval(tick);
          live--;
          resolve();
        };
        const tick = setInterval(() => {
          if (!paused && (left -= 50) <= 0) end();
        }, 50);
        signal.addEventListener("abort", () => {
          cut.push(l.text);
          end();
        });
      }),
    setPaused: (p) => void (paused = p),
    setVolume: vi.fn(),
    dispose: vi.fn(),
  };
  return { engine, said, cut, prepared, overlap: () => mostAtOnce };
};

type Script = Partial<Record<BoothBeat, BoothLine[]>>;
const setUp = (plays: Script[]) => {
  const fake = createFakeEngine();
  const captions: (string | null)[] = [];
  const writer: CommentaryWriter = {
    write: ({ event, beat }) => plays[event.seq - 1][beat] ?? [],
    reset: vi.fn(),
  };
  const booth = createBoothConductor({
    writer,
    engine: fake.engine,
    onLine: (l) => captions.push(l?.text ?? null),
  });
  const plan = (seq: number) =>
    booth.plan(
      Object.keys(plays[seq - 1]).map((beat) => ({ beat, event: { seq } }) as BoothRequest),
    );
  return { ...fake, booth, captions, plan };
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("booth conductor", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    return () => vi.useRealTimers();
  });

  it("prepares a play at once but says nothing before its cue", async () => {
    const { booth, plan, prepared, said } = setUp([
      { windup: [line("Deals.")], result: [line("Nice.", 4, "color"), line("Gone!", 10)] },
    ]);
    plan(1);
    await pass(5000);
    expect(prepared).toEqual(["Deals.", "Gone!", "Nice."]);
    expect(said).toEqual([]);
    booth.cue(1, "windup");
    await pass(3000);
    expect(said).toEqual(["Deals."]);
  });

  it("takes turns and never talks over itself", async () => {
    const { booth, plan, said, overlap, captions } = setUp([
      {
        matchup: [line("A."), line("B.", 4, "color")],
        windup: [line("C.")],
        result: [line("D.", 10)],
      },
    ]);
    plan(1);
    for (const beat of ["matchup", "windup", "result"] as const) {
      booth.cue(1, beat);
      await pass(400);
    }
    await pass(6000);
    expect(overlap()).toBe(1);
    expect(said[said.length - 1]).toBe("D.");
    expect(captions[captions.length - 1]).toBeNull();
    expect(booth.isSpeaking()).toBe(false);
  });

  it("drops what was waiting when a new cue arrives, so no backlog builds", async () => {
    const plays = Array.from({ length: 20 }, (_, i) => ({
      result: [line(`Call ${i}.`, 10), line(`More ${i}.`), line(`Yet more ${i}.`)],
    }));
    const { booth, plan, said } = setUp(plays);
    for (let seq = 1; seq <= 20; seq++) {
      plan(seq);
      booth.cue(seq, "result");
      await pass(100);
    }
    await pass(8000);
    expect(said.length).toBeLessThan(9);
    expect(said).toContain("Call 19.");
  });

  it("lets a call cut into small talk", async () => {
    const { booth, plan, cut, said } = setUp([
      { between_pitches: [line("Chat.", 2, "color")], result: [line("Gone!", 10)] },
    ]);
    plan(1);
    booth.cue(1, "between_pitches");
    await pass(300);
    booth.cue(1, "result");
    await pass(400);
    expect(cut).toEqual(["Chat."]);
    expect(said).toEqual(["Chat.", "Gone!"]);
  });

  it("goes quiet on skip and ignores cues from the skipped play", async () => {
    const { booth, plan, said, cut, captions } = setUp([
      { windup: [line("Deals."), line("Again.")], result: [line("Gone!", 10)] },
      { result: [line("Next.", 10)] },
    ]);
    plan(1);
    booth.cue(1, "windup");
    await pass(300);
    booth.flush();
    booth.cue(1, "result");
    await pass(3000);
    expect(cut).toEqual(["Deals."]);
    expect(said).toEqual(["Deals."]);
    expect(captions[captions.length - 1]).toBeNull();
    plan(2);
    booth.cue(2, "result");
    await pass(100);
    expect(said).toContain("Next.");
  });

  it("holds everything while paused and carries on afterwards", async () => {
    const { booth, plan, said } = setUp([{ matchup: [line("A."), line("B.")] }]);
    plan(1);
    booth.cue(1, "matchup");
    await pass(1050);
    booth.setPaused(true);
    await pass(10000);
    expect(said).toEqual(["A."]);
    booth.setPaused(false);
    await pass(2000);
    expect(said).toEqual(["A.", "B."]);
  });
});
