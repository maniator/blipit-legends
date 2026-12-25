import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createStadiumAudio } from ".";
import { CLAP_LEAD } from "./crowd/crowdPlayer";
import { FakeAudioContext } from "./fakeAudio.testHelper";
import type { CrowdMusic, StadiumAudio } from "./types";

/** Vendors, fans and whistles come and go on their own. */
const LIFE = /^(fan|vendor|scatter|whistle)_/;

const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

describe("createStadiumAudio", () => {
  let audio: StadiumAudio;
  const context = () => FakeAudioContext.latest!;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.latest = null;
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal("fetch", (url: string) =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve({ name: /([^/]+)\.mp3$/.exec(url)![1] }),
      }),
    );
    audio = createStadiumAudio({ identity: "Mesa Foxes" });
  });
  afterEach(() => {
    audio.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const unlock = async () => {
    await audio.unlock();
    await settle();
    return context();
  };

  it("is silent and harmless before a gesture", () => {
    audio.playSound("bat_solid", [0, 1, 0], 1);
    audio.playUmpire("strike");
    audio.playPlayer("mine", "CF", [0, 1.7, -90]);
    audio.playCrowd("cheer", 1, 1);
    audio.setPaused(true);
    audio.setPaused(false);
    audio.fadeOrgan(1);
    audio.flush();
    expect(audio.playOrgan("run", { maxDuration: 10 })).toBe(0);
    expect(audio.boothInput()).toBeNull();
    expect(FakeAudioContext.latest).toBeNull();
  });

  it("survives a browser without Web Audio", async () => {
    vi.stubGlobal("AudioContext", undefined);
    await expect(audio.unlock()).resolves.toBeUndefined();
    expect(audio.playOrgan("run", { maxDuration: 10 })).toBe(0);
  });

  it("keeps working when the clips cannot be downloaded", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const ctx = await unlock();
    audio.playCrowd("cheer", 1, 1);
    audio.playUmpire("out");
    expect(ctx.sounding()).toEqual([]);
    expect(audio.playOrgan("run", { maxDuration: 10 })).toBeGreaterThan(1);
  });

  it("starts the crowd hum once and offers the booth an input", async () => {
    const ctx = await unlock();
    await unlock();
    expect(
      ctx
        .sounding()
        .filter((name) => !LIFE.test(name))
        .sort(),
    ).toEqual(["bed_high", "bed_low"]);
    expect(audio.boothInput()).not.toBeNull();
  });

  it("fills the time between pitches, and stops when the crowd is muted", async () => {
    const ctx = await unlock();
    const moments = () =>
      ctx.nodes.filter((node) => LIFE.test(node.buffer?.name ?? "") && node.startedAt !== null);
    ctx.advance(60);
    const starts = moments().map((node) => node.startedAt!);
    expect(starts.length).toBeGreaterThan(7);
    const gaps = starts.slice(1).map((at, i) => at - starts[i]);
    expect(Math.max(...gaps)).toBeLessThan(20);
    audio.setVolume("crowd", 0);
    ctx.advance(1);
    const before = moments().length;
    ctx.advance(60);
    expect(moments().length).toBe(before);
    expect(ctx.sounding()).toEqual([]);
    audio.setVolume("crowd", 1);
    ctx.advance(20);
    expect(moments().length).toBeGreaterThan(before);
  });

  it("schedules nothing on a channel at 0", async () => {
    (["crowd", "effects", "music", "pa"] as const).forEach((channel) =>
      audio.setVolume(channel, 0),
    );
    const ctx = await unlock();
    audio.playCrowd("roar", 1, 1);
    audio.playSound("bat_solid", null, 1);
    audio.playUmpire("strike");
    expect(audio.playOrgan("pregame", { maxDuration: 30 })).toBe(0);
    expect(ctx.sounding()).toEqual([]);
    expect(ctx.keysBetween(0, 99)).toBe(0);
  });

  it("stops the organ and its clapping when music is muted, and leaves the crowd alone", async () => {
    const ctx = await unlock();
    audio.playOrgan("clap", { maxDuration: 12 });
    expect(ctx.sounding().some((name) => name.startsWith("clap_"))).toBe(true);
    audio.setVolume("music", 0);
    ctx.advance(0.5);
    expect(
      ctx
        .sounding()
        .filter((name) => !LIFE.test(name))
        .sort(),
    ).toEqual(["bed_high", "bed_low"]);
  });

  it("freezes the clock on pause and carries on from the same place", async () => {
    const ctx = await unlock();
    audio.playOrgan("half_inning", { maxDuration: 30 });
    audio.setPaused(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(ctx.state).toBe("suspended");
    audio.setPaused(false);
    await settle();
    expect(ctx.state).toBe("running");
    ctx.advance(12);
    expect(ctx.keysBetween(10, 14)).toBeGreaterThan(5);
  });

  it("does not freeze after a pause that was undone at once", async () => {
    const ctx = await unlock();
    audio.setPaused(true);
    audio.setPaused(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(ctx.state).toBe("running");
  });

  it("stays paused when unlocked while paused", async () => {
    audio.setPaused(true);
    expect((await unlock()).state).toBe("suspended");
  });

  it("flush silences one-shots, music and later notes but not the hum", async () => {
    const ctx = await unlock();
    audio.playCrowd("roar", 1, 1);
    audio.playUmpire("strikeout");
    audio.playOrgan("stretch", { maxDuration: 45 });
    ctx.advance(6);
    audio.flush();
    ctx.advance(1);
    expect(
      ctx
        .sounding()
        .filter((name) => !LIFE.test(name))
        .sort(),
    ).toEqual(["bed_high", "bed_low"]);
    const from = ctx.currentTime;
    ctx.advance(30);
    expect(ctx.keysBetween(from + 5, from + 30)).toBe(0);
  });

  it("announces the stretch before the organ comes in, within the time allowed", async () => {
    const ctx = await unlock();
    const seconds = audio.playOrgan("stretch", { maxDuration: 45 });
    expect(seconds).toBeLessThanOrEqual(45);
    expect(ctx.sounding()).toContain("pa_stretch");
    expect(ctx.sounding()).toContain("singalong");
    expect(ctx.keysBetween(0, 5)).toBe(0);
    expect(ctx.keysBetween(5, 9)).toBeGreaterThan(5);
  });

  it("drops the announcement rather than the music when time is short", async () => {
    const ctx = await unlock();
    const seconds = audio.playOrgan("pitching_change", { maxDuration: 9 });
    expect(ctx.sounding()).not.toContain("pa_pitching_change");
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(9);
  });

  describe("opening a break the way TV does", () => {
    const themes = (ctx: FakeAudioContext) =>
      ctx.nodes.filter(
        (node) => (node.buffer as { name?: string } | undefined)?.name === "tv_break",
      );

    it("plays the theme, then lets the park's organ be heard", async () => {
      const ctx = await unlock();
      audio.setOnAir(true);
      const heard: (CrowdMusic | null)[] = [];
      audio.onMusic((music) => heard.push(music));
      const seconds = audio.playOrgan("half_inning", { maxDuration: 18 });
      expect(themes(ctx)).toHaveLength(1);
      const { startsIn, seconds: length } = heard[0]!;
      expect(startsIn).toBeGreaterThan(1);
      expect(ctx.keysBetween(0, startsIn - 0.05)).toBe(0);
      expect(startsIn + length).toBeCloseTo(seconds, 1);
      expect(seconds).toBeLessThanOrEqual(18);
    });

    it.each([
      ["from a seat in the park", () => audio.setOnAir(false), "half_inning", 18],
      ["with the music off", () => audio.setVolume("music", 0), "half_inning", 18],
      ["in a break too short for both", () => {}, "half_inning", 5],
      ["while a batter walks up", () => {}, "at_bat", 18],
    ] as const)("leaves the theme out %s", async (_, change, piece, maxDuration) => {
      const ctx = await unlock();
      audio.setOnAir(true);
      change();
      audio.playOrgan(piece, { maxDuration });
      expect(themes(ctx)).toHaveLength(0);
    });

    it.each([
      ["the game is skipped ahead", () => audio.flush()],
      ["the music is turned off", () => audio.setVolume("music", 0)],
      ["the viewer moves to a seat in the park", () => audio.setOnAir(false)],
    ])("cuts the theme off when %s", async (_, change) => {
      const ctx = await unlock();
      audio.setOnAir(true);
      audio.playOrgan("half_inning", { maxDuration: 18 });
      const [theme] = themes(ctx);
      const end = theme.stopAt;
      change();
      expect(theme.stopAt).toBeLessThan(end);
    });
  });

  describe("a home hitter walking up", () => {
    const songs = (ctx: FakeAudioContext) =>
      ctx.sounding().filter((name) => name.startsWith("walkup_"));

    it("hears their own song in place of the organ, the same one every time", async () => {
      const ctx = await unlock();
      const heard: (CrowdMusic | null)[] = [];
      audio.onMusic((music) => heard.push(music));
      const seconds = audio.playOrgan("at_bat", { maxDuration: 18, walkUp: 3 });
      const [first] = songs(ctx);
      expect(first).toBeDefined();
      expect(ctx.keysBetween(0, 18)).toBe(0);
      expect(heard).toEqual([expect.objectContaining({ claps: [], sung: false, seconds: 2 })]);
      expect(seconds).toBeCloseTo(2, 0);
      audio.fadeOrgan(0.8);
      expect(heard.at(-1)).toBeNull();
      ctx.currentTime = 5;
      expect(songs(ctx)).toEqual([]);
      audio.playOrgan("at_bat", { maxDuration: 18, walkUp: 3 });
      expect(songs(ctx)).toEqual([first]);
    });

    it("gets the organ when there is no time for the whole song", async () => {
      const ctx = await unlock();
      audio.playOrgan("at_bat", { maxDuration: 1.9, walkUp: 3 });
      expect(songs(ctx)).toEqual([]);
    });

    it("gets the organ when the song never arrived", async () => {
      vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
      const ctx = await unlock();
      expect(audio.playOrgan("at_bat", { maxDuration: 18, walkUp: 3 })).toBeGreaterThan(1);
      expect(ctx.keysBetween(0, 18)).toBeGreaterThan(0);
    });

    it("walks up in silence with the music off", async () => {
      const ctx = await unlock();
      audio.setVolume("music", 0);
      expect(audio.playOrgan("at_bat", { maxDuration: 18, walkUp: 3 })).toBe(0);
      expect(songs(ctx)).toEqual([]);
    });
  });

  it("splits the crowd by who benefited", async () => {
    const ctx = await unlock();
    audio.playCrowd("cheer", 0.8, 1);
    expect(ctx.sounding()).not.toContain("groan_1");
    ctx.advance(1);
    audio.playCrowd("cheer", 0.8, 0);
    expect(ctx.sounding()).toContain("groan_1");
  });

  it("places field sounds around the camera in 3D and plainly in Classic", async () => {
    const ctx = await unlock();
    const panners = () => ctx.nodes.filter((node) => node.kind === "panner").length;
    audio.playSound("glove_catch", [10, 1, -20], 1);
    expect(panners()).toBe(0);
    audio.setListener({ position: [6, 9, -125], forward: [0, 0, 1] });
    const before = panners();
    ctx.advance(1);
    audio.playSound("glove_catch", [10, 1, -20], 1);
    expect(panners()).toBe(before + 1);
  });

  describe("from the right-field bleachers", () => {
    const calls = (ctx: FakeAudioContext) =>
      ctx.nodes.filter((node) => node.buffer?.name?.startsWith("ump_"));
    const sit = async (onAir: boolean) => {
      const ctx = await unlock();
      audio.setOnAir(onAir);
      audio.setListener({ position: [47, 5, -111], forward: [-0.4, 0, 0.9] });
      audio.playUmpire("strike");
      return { ctx, call: calls(ctx)[0], asked: ctx.currentTime };
    };

    it("hears the umpire a third of a second later than TV does", async () => {
      const seat = await sit(false);
      expect(seat.call.startedAt! - seat.asked).toBeCloseTo(0.35, 1);
      const tv = await sit(true);
      expect(calls(tv.ctx).at(-1)!.startedAt).toBe(tv.asked);
    });

    it("hears nothing of a call that was skipped while on its way", async () => {
      const { ctx, call, asked } = await sit(false);
      ctx.advance(0.1);
      audio.flush();
      expect(call.stopAt).toBeLessThan(asked + 0.35);
    });
  });

  describe("when cues arrive late and bunched", () => {
    const reactions = (ctx: FakeAudioContext) =>
      ctx.sounding().filter((name) => !name.startsWith("bed_") && !LIFE.test(name));

    it("hears one moment once", async () => {
      const ctx = await unlock();
      for (let i = 0; i < 10; i++) audio.playCrowd("cheer", 1, 1);
      expect(reactions(ctx)).toHaveLength(1);
    });

    it("gives each player one voice, takes turns with the wording and stops one shout for the next", async () => {
      const ctx = await unlock();
      const shouts = () =>
        reactions(ctx)
          .filter((name) => name.startsWith("call_"))
          .sort();
      audio.playPlayer("mine", "CF", [0, 1.7, -90]);
      audio.playPlayer("yours", "SS", [-10, 1.7, -40]);
      expect(shouts()).toEqual(["call_outfield_got", "call_short_yours"]);
      audio.playPlayer("mine", "LF", [-40, 1.7, -80]);
      ctx.advance(0.3);
      expect(shouts()).toEqual(["call_outfield_mine", "call_short_yours"]);
      audio.flush();
      ctx.advance(0.3);
      expect(shouts()).toEqual([]);
    });

    it("hears no player or bench line again within four minutes", async () => {
      const ctx = await unlock();
      audio.setVolume("crowd", 0);
      const heard = () =>
        ctx.nodes.filter((node) => /^(call_|dugout)/.test(node.buffer?.name ?? ""));
      const everything = () => {
        audio.playPlayer("mine", "CF", [0, 1.7, -90]);
        audio.playBench("hands");
      };
      everything();
      ctx.advance(60);
      everything();
      ctx.advance(60);
      everything();
      expect(heard().map(({ buffer }) => buffer!.name)).toEqual([
        "call_outfield_got",
        "dugout",
        "call_outfield_mine",
      ]);
      ctx.advance(125);
      everything();
      expect(heard()).toHaveLength(5);
    });

    it("answers no shout that was not heard", async () => {
      const ctx = await unlock();
      const heard = () =>
        ctx.nodes.filter((node) => /^(call_|dugout)/.test(node.buffer?.name ?? ""));
      audio.playPlayer("yours", "SS", [-10, 1.7, -40]);
      audio.playBench("hands");
      expect(heard()).toHaveLength(0);
      audio.playPlayer("mine", "CF", [0, 1.7, -90]);
      audio.playPlayer("yours", "SS", [-10, 1.7, -40]);
      audio.playBench("hands");
      expect(heard()).toHaveLength(3);
    });

    it("hears nothing from players who have no such recording, or with the field muted", async () => {
      const ctx = await unlock();
      audio.playPlayer("going", "C", [0, 1.7, 1]);
      audio.playPlayer("going", "batter", [0, 1.7, 0]);
      audio.setVolume("effects", 0);
      audio.playPlayer("one", "C", [0, 1.7, 1]);
      expect(reactions(ctx).filter((name) => name.startsWith("call_"))).toEqual([]);
    });

    it("hears a player from the seat as far off as he is", async () => {
      const ctx = await unlock();
      audio.setOnAir(false);
      audio.setListener({ position: [0, 3, 20], forward: [0, 0, -1] });
      audio.playPlayer("mine", "CF", [0, 1.7, -90]);
      const shout = ctx.nodes.find((node) => node.buffer?.name === "call_outfield_got")!;
      expect(shout.startedAt! - ctx.currentTime).toBeCloseTo(110 / 345, 1);
    });

    it("never lets the crowd or the umpire pile up", async () => {
      const ctx = await unlock();
      const kinds = ["cheer", "roar", "applause", "groan", "gasp", "boo", "anticipate"] as const;
      const calls = ["ball", "strike", "foul", "out", "safe"] as const;
      kinds.forEach((kind) => audio.playCrowd(kind, 1, null));
      calls.forEach((call) => audio.playUmpire(call));
      ctx.advance(0.7);
      const left = reactions(ctx);
      expect(left.filter((name) => name.startsWith("ump_"))).toEqual(["ump_safe_1"]);
      expect(left.length).toBeLessThanOrEqual(5);
    });

    it("drops cues sent while paused instead of saving them up", async () => {
      const ctx = await unlock();
      audio.setPaused(true);
      await vi.advanceTimersByTimeAsync(200);
      audio.playCrowd("roar", 1, 1);
      audio.playUmpire("out");
      expect(audio.playOrgan("run", { maxDuration: 9 })).toBe(0);
      audio.setPaused(false);
      audio.playSound("bat_solid", null, 1);
      await settle();
      expect(reactions(ctx)).toEqual([]);
      audio.playCrowd("cheer", 1, 1);
      expect(reactions(ctx)).toEqual(["cheer_1"]);
    });

    it("drops cues while the browser holds the clock", async () => {
      const ctx = await unlock();
      ctx.state = "interrupted";
      await vi.advanceTimersByTimeAsync(1000);
      audio.playCrowd("roar", 1, 1);
      expect(reactions(ctx)).toEqual([]);
    });

    it("plays the next play cleanly right after a skip", async () => {
      const ctx = await unlock();
      audio.playCrowd("roar", 1, 1);
      audio.playOrgan("homerun", { maxDuration: 12 });
      audio.flush();
      ctx.advance(0.01);
      audio.playOrgan("at_bat", { maxDuration: 6 });
      audio.playUmpire("strike");
      ctx.advance(0.5);
      expect(reactions(ctx)).toEqual(["ump_strike_1"]);
      expect(ctx.keysBetween(0.4, 3)).toBeGreaterThan(3);
    });

    it("skips organ notes missed during a stall", async () => {
      const ctx = await unlock();
      audio.playOrgan("half_inning", { maxDuration: 40 });
      const prompt = ctx.nodes.filter((node) => node.kind === "constant").at(-1)!;
      ctx.currentTime = 7;
      prompt.ended = true;
      prompt.onended?.();
      const cluster = ctx.nodes.filter(
        (node) => node.kind === "oscillator" && node.startedAt! >= 6.99 && node.startedAt! < 7.01,
      );
      expect(cluster.length).toBeLessThan(8);
      ctx.advance(8);
      expect(ctx.keysBetween(9, 12)).toBeGreaterThan(5);
    });
  });

  describe("telling the stands about the music", () => {
    let heard: (CrowdMusic | null)[];
    beforeEach(() => {
      heard = [];
      audio.onMusic((music) => heard.push(music));
    });

    it("says when the song starts, after the announcement", async () => {
      const ctx = await unlock();
      const seconds = audio.playOrgan("stretch", { maxDuration: 45 });
      expect(heard).toHaveLength(1);
      const { startsIn, claps, seconds: length, sung } = heard[0]!;
      expect(sung).toBe(true);
      expect(claps.length).toBeGreaterThan(0);
      expect(startsIn).toBeGreaterThan(5);
      expect(startsIn + length).toBeCloseTo(seconds, 1);
      expect(ctx.keysBetween(0, startsIn - 0.05)).toBe(0);
      expect(ctx.keysBetween(startsIn - 0.05, startsIn + 1)).toBeGreaterThan(0);
    });

    it("keeps the hands moving when only the crowd is muted", async () => {
      await unlock();
      audio.setVolume("crowd", 0);
      audio.playOrgan("clap", { maxDuration: 12 });
      expect(heard[0]!.claps.length).toBeGreaterThan(0);
      expect(heard[0]!.startsIn).toBeLessThan(0.2);
    });

    it("says nothing when the music is muted", async () => {
      await unlock();
      audio.setVolume("music", 0);
      audio.playOrgan("stretch", { maxDuration: 45 });
      expect(heard).toEqual([]);
    });

    it.each([
      ["faded", () => audio.fadeOrgan(0.8)],
      ["flushed", () => audio.flush()],
      ["muted", () => audio.setVolume("music", 0)],
      ["disposed", () => audio.dispose()],
    ])("says once that the tune was %s", async (_, stop) => {
      await unlock();
      audio.playOrgan("clap", { maxDuration: 12 });
      stop();
      stop();
      expect(heard).toHaveLength(2);
      expect(heard[1]).toBeNull();
    });

    it("sends nothing when a tune has already ended by itself", async () => {
      const ctx = await unlock();
      ctx.advance(audio.playOrgan("clap", { maxDuration: 12 }) + 0.1);
      audio.fadeOrgan(0.8);
      audio.flush();
      expect(heard).toHaveLength(1);
    });

    it("says that a tune was replaced before naming the next", async () => {
      const ctx = await unlock();
      audio.playOrgan("clap", { maxDuration: 12 });
      ctx.advance(1);
      audio.playOrgan("charge", { maxDuration: 8 });
      expect(heard.map((music) => music !== null)).toEqual([true, false, true]);
    });

    it("lets a listener stop the music again", async () => {
      await unlock();
      audio.onMusic(() => audio.fadeOrgan(0));
      context().advance(10);
      expect(audio.playOrgan("clap", { maxDuration: 12 })).toBe(0);
      audio.flush();
      expect(heard).toHaveLength(2);
    });

    it("brings the hands together on the beats it names, the first one included", async () => {
      const ctx = await unlock();
      for (let i = 0; i < 12; i++) {
        heard.length = 0;
        const from = ctx.currentTime;
        ctx.nodes.length = 0;
        audio.playOrgan("clap", { maxDuration: 5 });
        const { startsIn, claps } = heard.at(-1)!;
        const starts = ctx.nodes
          .filter((node) => node.buffer?.name?.startsWith("clap_"))
          .map((node) => node.startedAt!);
        expect(starts).toHaveLength(claps.length);
        starts.forEach((at, n) => {
          const beat = from + startsIn + claps[n];
          expect(Math.abs(at + CLAP_LEAD - beat)).toBeLessThan(0.02);
        });
        ctx.advance(6);
      }
    });

    it("stops telling a listener that has left", async () => {
      await unlock();
      const late: unknown[] = [];
      const leave = audio.onMusic((music) => late.push(music));
      leave();
      audio.playOrgan("clap", { maxDuration: 12 });
      expect(late).toEqual([]);
      expect(heard).toHaveLength(1);
    });
  });

  describe("a commercial over the loudspeakers", () => {
    const LINES = ["/read.mp3", "/asks.mp3", "/answer.mp3"];
    const spoken = () =>
      context()
        .nodes.filter(({ buffer }) => ["read", "asks", "answer"].includes(buffer?.name ?? ""))
        .filter(({ startedAt }) => startedAt !== null);
    const ask = async (maxDuration = 60) => {
      audio.playCommercial(Promise.resolve(LINES), { maxDuration });
      await settle();
    };

    it("takes over from the organ and is said in turn", async () => {
      await unlock();
      audio.playOrgan("half_inning", { maxDuration: 60 });
      await ask();
      const lines = spoken();
      expect(lines.map(({ buffer }) => buffer!.name)).toEqual(["read", "asks", "answer"]);
      const [read, asks, answer] = lines;
      expect(asks.startedAt).toBeGreaterThan(read.startedAt! + read.buffer!.duration);
      expect(answer.startedAt).toBeGreaterThan(asks.startedAt! + asks.buffer!.duration);
    });

    it("stops when the pitcher comes set or the viewer skips ahead", async () => {
      const ctx = await unlock();
      await ask();
      audio.fadeOrgan(0.8);
      expect(spoken().every(({ stopAt }) => stopAt <= ctx.currentTime + 0.8)).toBe(true);
      audio.playCommercial(Promise.resolve(LINES), { maxDuration: 60 });
      audio.flush();
      const before = spoken().length;
      await settle();
      expect(spoken()).toHaveLength(before);
    });

    it("tells when each line starts, or that there will be none", async () => {
      const ctx = await unlock();
      const said: [number | null, number][] = [];
      const onLine = (line: number | null) => said.push([line, ctx.currentTime]);
      audio.playCommercial(Promise.resolve(LINES), { maxDuration: 60, onLine });
      await settle();
      expect(said).toEqual([]);
      for (let i = 0; i < 400; i++) ctx.advance(0.05);
      const starts = spoken().map(({ startedAt }) => startedAt!);
      expect(said.map(([line]) => line)).toEqual([0, 1, 2]);
      said.forEach(([, at], i) => expect(Math.abs(at - starts[i])).toBeLessThan(0.11));
      audio.playCommercial(Promise.resolve(null), { maxDuration: 60, onLine });
      audio.playCommercial(Promise.resolve(LINES), { maxDuration: 1, onLine });
      await settle();
      expect(said.slice(3).map(([line]) => line)).toEqual([null, null]);
    });

    it("says at once that there will be none before sound is allowed", () => {
      const onLine = vi.fn();
      audio.playCommercial(Promise.resolve(LINES), { maxDuration: 60, onLine });
      expect(onLine).toHaveBeenCalledExactlyOnceWith(null);
    });

    it("stays out when the list of recordings comes too late", async () => {
      const ctx = await unlock();
      let arrive = (_: string[]) => {};
      const late = () => new Promise<string[]>((resolve) => (arrive = resolve));
      audio.playCommercial(late(), { maxDuration: 60 });
      audio.flush();
      arrive(LINES);
      await settle();
      expect(spoken()).toEqual([]);
      audio.playCommercial(late(), { maxDuration: 10 });
      ctx.advance(9);
      arrive(LINES);
      await settle();
      expect(spoken()).toEqual([]);
    });

    it("gives the break back to the organ, and makes way for announcers", async () => {
      const ctx = await unlock();
      const tunes = vi.fn();
      audio.onMusic((music) => music && tunes());
      await ask();
      expect(tunes).not.toHaveBeenCalled();
      ctx.advance(20);
      expect(tunes).toHaveBeenCalledOnce();
      await ask();
      audio.setVolume("music", 0);
      await ask();
      const [last] = spoken().slice(-1);
      audio.setVolume("music", 0);
      expect(last.stopAt).toBeGreaterThan(ctx.currentTime + 1);
      audio.setVolume("booth", 1);
      expect(last.stopAt).toBeLessThan(ctx.currentTime + 1);
    });

    it("is not begun without the time, the sound or all of the recordings", async () => {
      await unlock();
      await ask(1);
      audio.setVolume("pa", 0);
      await ask();
      audio.setVolume("pa", 1);
      vi.stubGlobal("fetch", (url: string) => Promise.resolve({ ok: !url.includes("answer") }));
      await ask();
      expect(spoken()).toEqual([]);
    });
  });

  it("closes the context for good on dispose", async () => {
    const ctx = await unlock();
    audio.dispose();
    expect(ctx.state).toBe("closed");
    await audio.unlock();
    expect(context()).toBe(ctx);
  });
});
