import type { BoothBeat } from "@blipit/scene3d/timeline/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createBoothConductor } from "./conductor";
import type { BoothLine, BoothRequest, CommentaryWriter, VoiceEngine } from "./types";

const line = (text: string, priority = 6, speaker: BoothLine["speaker"] = "play_by_play") => ({
  text,
  priority,
  speaker,
  energy: "calm" as const,
});

/** Lines take exactly one second, on the fake clock, unless cut off or paused. */
const createFakeEngine = (slow: { readyAfter?: number; unheard?: string[] } = {}) => {
  const said: string[] = [];
  const cut: string[] = [];
  const prepared: string[] = [];
  let live = 0;
  let mostAtOnce = 0;
  let paused = false;
  const engine: VoiceEngine = {
    kind: "silent",
    whenReady: () => new Promise((resolve) => setTimeout(resolve, slow.readyAfter ?? 0)),
    prepare: async (l) => void prepared.push(l.text),
    speak: (l, signal) =>
      new Promise((resolve) => {
        said.push(l.text);
        mostAtOnce = Math.max(mostAtOnce, ++live);
        let left = 1000;
        const end = (heard: boolean) => {
          clearInterval(tick);
          live--;
          resolve(heard);
        };
        const tick = setInterval(() => {
          if (!paused && (left -= 50) <= 0) end(!slow.unheard?.includes(l.text));
        }, 50);
        signal.addEventListener("abort", () => {
          cut.push(l.text);
          end(false);
        });
      }),
    setPaused: (p) => void (paused = p),
    setVolume: vi.fn(),
    dispose: vi.fn(),
  };
  return { engine, said, cut, prepared, overlap: () => mostAtOnce };
};

type Script = Partial<Record<BoothBeat, BoothLine[]>>;
const setUp = (plays: Script[], slow?: Parameters<typeof createFakeEngine>[0]) => {
  const fake = createFakeEngine(slow);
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

  it("knows whether something is still to be said", async () => {
    const { booth, plan } = setUp([{ windup: [line("Deals.")], result: [line("Gone!", 10)] }]);
    expect(booth.expects(1, "Gone!")).toBe(false);
    plan(1);
    expect(booth.expects(1, "Gone!")).toBe(true);
    expect(booth.expects(2, "Gone!")).toBe(false);
    expect(booth.expects(1, "Foul.")).toBe(false);
    booth.cue(1, "result");
    await pass(3000);
    expect(booth.expects(1, "Gone!")).toBe(false);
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

  // "Here comes the runner!", after the slide.
  it("cuts nobody off for an answer to a call that comes too late", async () => {
    const hit = { ...line("A fly ball!", 10), within: 600 };
    const chase = { ...line("He's on the run!", 10), reply: true };
    const { booth, plan, cut, said } = setUp([
      { windup: [line("Deals.")], contact: [hit, chase], result: [line("Caught.", 10)] },
    ]);
    plan(1);
    booth.cue(1, "windup");
    await pass(100);
    booth.cue(1, "contact");
    await pass(3000);
    expect(cut).toEqual([]);
    expect(said).toEqual(["Deals."]);
  });

  it("leaves out what would come too late, and cuts nobody off for it", async () => {
    const going = { ...line("The runner's going!", 10), within: 600 };
    const { booth, plan, cut, said } = setUp([
      { windup: [line("Deals.")], contact: [going], result: [line("Safe!", 10)] },
      { contact: [going] },
    ]);
    plan(1);
    booth.cue(1, "windup");
    await pass(100);
    booth.cue(1, "contact");
    await pass(3000);
    booth.cue(1, "result");
    await pass(3000);
    expect(said).toEqual(["Deals.", "Safe!"]);
    expect(cut).toEqual([]);
    plan(2);
    booth.cue(2, "contact");
    await pass(600);
    expect(said).toContain("The runner's going!");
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

  const HELLO: Script = {
    welcome: [line("Hello."), { ...line("Thanks, Walt.", 4, "color"), reply: true }],
    matchup: [line("Leading off.")],
  };

  it("holds the welcome until a slow voice is ready, then plays the whole exchange", async () => {
    const { booth, plan, said, captions } = setUp([HELLO], { readyAfter: 3000 });
    plan(1);
    booth.cue(1, "welcome");
    await pass(2900);
    expect(said).toEqual([]);
    expect(captions).toEqual([]);
    await pass(3000);
    expect(said).toEqual(["Hello.", "Thanks, Walt."]);
  });

  it("drops the whole welcome if play starts before the voice does", async () => {
    const { booth, plan, said } = setUp([HELLO], { readyAfter: 5000 });
    plan(1);
    booth.cue(1, "welcome");
    await pass(4000);
    booth.cue(1, "matchup");
    await pass(8000);
    expect(said).toEqual(["Leading off."]);
  });

  it("does not wait for ever for a voice that never comes", async () => {
    const { booth, plan, said } = setUp([HELLO], { readyAfter: 1e9 });
    plan(1);
    booth.cue(1, "welcome");
    await pass(9000);
    expect(said).toContain("Hello.");
    const ready = vi.fn();
    void booth.whenReady(2000).then(ready);
    await pass(2100);
    expect(ready).toHaveBeenCalled();
  });

  it("never answers a line the audience did not hear", async () => {
    const answer = { ...line("Good one, Walt.", 4, "color"), reply: true };
    const again = { ...line("I try.", 2), reply: true };
    const { booth, plan, said } = setUp(
      [{ between_pitches: [line("Joke."), answer, again, line("Two and one.")] }],
      { unheard: ["Joke."] },
    );
    plan(1);
    booth.cue(1, "between_pitches");
    await pass(6000);
    expect(said).toEqual(["Joke.", "Two and one."]);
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
