import "@blipit/scene3d/renderer/ballpark/crowd/inflate.testHelper";

import {
  behave,
  type Music,
  type Reaction,
} from "@blipit/scene3d/renderer/ballpark/crowd/behavior";
import { CLIPS } from "@blipit/scene3d/renderer/ballpark/crowd/clips";
import { plainFaces } from "@blipit/scene3d/renderer/ballpark/crowd/faces";
import { parseCrowd } from "@blipit/scene3d/renderer/ballpark/crowd/library";
import { SONG, SONG_CLAPS, SONG_SECONDS } from "@blipit/scene3d/renderer/ballpark/crowd/lyrics";
import { createWalkers, stepOf } from "@blipit/scene3d/renderer/ballpark/crowd/walkers";
import type { CrowdReaction } from "@blipit/scene3d/timeline/types";
import { STRETCH } from "@feat/broadcast/audio/organ/repertoire/ceremony";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

const file = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../../../../../packages/scene3d/public/broadcast/ballpark/crowd.bin",
  ),
);
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
const library = await parseCrowd(bytes, plainFaces(1));

const fans = Array.from({ length: 400 }, (_, i) => ({
  seed: Math.imul(i + 1, 2654435761) >>> 0,
  mind: {
    supports: (i % 2) as 0 | 1,
    energy: (i % 10) / 10,
    party: Math.floor(i / 3),
    friend: ([1, -1, 0] as const)[i % 3]!,
  },
}));
const roar: Reaction = { kind: "roar", at: 10, intensity: 1, favors: 1 };
const onFeet = (pose: string): boolean => !pose.startsWith("sit");
const standing = (supports: 0 | 1, time: number, reactions: Reaction[]): number => {
  const side = fans.filter((f) => f.mind.supports === supports);
  return (
    side.filter((f) => onFeet(behave(f.mind, f.seed, time, reactions).to)).length / side.length
  );
};

// Thousands of seats and people take a while on a busy build machine.
vi.setConfig({ testTimeout: 300_000 });

describe("the crowd file", () => {
  it("has every pose the clips use, for bodies of falling detail", () => {
    for (const clip of Object.values(CLIPS)) {
      for (let t = 0; t < 12; t += 0.31) {
        const m = clip.play(t, (t * 0.37) % 1, t);
        expect(() => [library.pose(clip.home), library.pose(m.from), library.pose(m.to)]).not.toThrow(); // prettier-ignore
      }
    }
    expect(library.bodies).toHaveLength(17);
    for (const { levels } of library.bodies) {
      const sizes = levels.map((g) => g.index!.count);
      expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    }
    expect(file.byteLength).toBeLessThan(5_000_000);
  });

  it("rejects anything else", async () => {
    await expect(parseCrowd(new ArrayBuffer(4), plainFaces(1))).rejects.toThrow("Not a crowd file");
    expect(() => library.pose("moonwalk")).toThrow("moonwalk");
  });
});

describe("behave", () => {
  it("depends only on the clock, so replays and seeking repeat exactly", () => {
    for (const f of fans.slice(0, 50)) {
      const once = behave(f.mind, f.seed, 13.37, [roar]);
      behave(f.mind, f.seed, 99, [roar]);
      expect(behave(f.mind, f.seed, 13.37, [roar])).toEqual(once);
    }
  });

  it("keeps a waiting crowd busy with many different things", () => {
    const doing = new Set(fans.map((f) => behave(f.mind, f.seed, 40, []).to));
    expect(doing.size).toBeGreaterThan(9);
    const moved = fans.filter(
      (f) => behave(f.mind, f.seed, 40, []).to !== behave(f.mind, f.seed, 52, []).to,
    );
    expect(moved.length).toBeGreaterThan(fans.length / 3);
  });

  it("brings one side to its feet and leaves the other in its seats", () => {
    expect(standing(1, 10, [roar])).toBeLessThan(0.05);
    expect(standing(1, 14, [roar])).toBeGreaterThan(0.7);
    expect(standing(0, 14, [roar])).toBeLessThan(0.35);
    expect(standing(0, 14, [{ ...roar, favors: 0 }])).toBeGreaterThan(0.7);
    expect(standing(1, 60, [roar])).toBe(0);
  });

  it("spreads the rise out instead of moving as one", () => {
    const starts = fans
      .filter((f) => f.mind.supports === 1)
      .map((f) => {
        const calm = behave(f.mind, f.seed, 10, []);
        for (let t = 10; t < 13; t += 0.02) {
          if (onFeet(behave(f.mind, f.seed, t, [roar]).to) && !onFeet(calm.to)) return t;
        }
        return null;
      })
      .filter((t): t is number => t !== null);
    const mean = starts.reduce((a, b) => a + b) / starts.length;
    const spread = Math.sqrt(starts.reduce((s, t) => s + (t - mean) ** 2, 0) / starts.length);
    expect(spread).toBeGreaterThan(0.1);
    expect(Math.min(...starts)).toBeGreaterThan(10.03);
  });

  it("answers every kind of reaction with valid blends", () => {
    const kinds: CrowdReaction[] = ["murmur", "anticipate", "cheer", "roar", "applause", "groan", "gasp", "boo", "stretch"]; // prettier-ignore
    for (const kind of kinds) {
      const reactions = [{ kind, at: 10, intensity: 0.9, favors: null }];
      let changed = 0;
      for (const f of fans) {
        for (const time of [10.2, 11.5, 13, 16, 24]) {
          const m = behave(f.mind, f.seed, time, reactions);
          expect(m.mix).toBeGreaterThanOrEqual(0);
          expect(m.mix).toBeLessThanOrEqual(1);
          if (m.to !== behave(f.mind, f.seed, time, []).to) changed++;
        }
      }
      expect(changed, kind).toBeGreaterThan(20);
    }
  });

  it("never jumps between sitting and standing, however reactions overlap", () => {
    const height = (m: { from: string; to: string; mix: number }): number => {
      const of = (pose: string): number => (pose.startsWith("sit") ? 0 : pose === "rise" ? 0.5 : 1);
      return of(m.from) * (1 - m.mix) + of(m.to) * m.mix;
    };
    const plan = (...kinds: [CrowdReaction, number][]): Reaction[] =>
      kinds.map(([kind, at]) => ({ kind, at, intensity: 0.9, favors: 1 }));
    for (const reactions of [
      plan(["roar", 10], ["applause", 14]),
      plan(["stretch", 10], ["cheer", 15]),
      plan(["anticipate", 10], ["gasp", 12.5], ["cheer", 13.5]),
    ]) {
      for (const f of fans.slice(0, 60)) {
        let last = height(behave(f.mind, f.seed, 10, []));
        for (let t = 10; t < 40; t += 1 / 60) {
          const now = height(behave(f.mind, f.seed, t, reactions.filter((r) => r.at <= t))); // prettier-ignore
          if (Math.abs(now - last) > 0.3) expect.fail(`jumped at ${t} from ${last} to ${now}`);
          last = now;
        }
      }
    }
  });

  it("sings and claps in time with the organ during the stretch", () => {
    expect(SONG.bpm).toBe(STRETCH[0]!.bpm);
    const stretch: Reaction = { kind: "stretch", at: 10, intensity: 1, favors: null };
    const at = (beat: number) =>
      fans.map((f) => behave(f.mind, f.seed, 10 + (beat * 60) / SONG.bpm, [stretch]));
    const shut = (beat: number): number => {
      const clapping = at(beat).filter((m) => m.from === "stand_clap_open");
      return clapping.reduce((sum, m) => sum + m.mix, 0) / clapping.length;
    };
    expect(at(30).filter((m) => (m.voice ?? 0) > 0.1).length).toBeGreaterThan(100);
    // Beats 24, 25 and 26 are one bar: rest, clap, clap.
    expect(shut(25)).toBeGreaterThan(shut(24) + 0.5);
    expect(shut(26)).toBeGreaterThan(shut(24) + 0.5);
    expect(at(30).filter((m) => onFeet(m.to)).length / fans.length).toBeGreaterThan(0.85);
  });

  describe("with music to follow", () => {
    const beat = 60 / 104;
    const claps = Array.from({ length: 12 }, (_, i) => i * beat);
    const rally = (music: Partial<Music> = {}): Reaction => ({
      kind: "rally",
      at: 10,
      intensity: 1,
      favors: 1,
      music: { at: 11, seconds: 8, claps, sung: false, ...music },
    });
    const song: Music = { at: 20, seconds: SONG_SECONDS, claps: SONG_CLAPS, sung: true };
    const stretch: Reaction = { kind: "stretch", at: 10, intensity: 1, favors: null, music: song };
    /** Fans with their hands together at a moment, out of those with their hands up to clap. */
    const together = (time: number, reactions: Reaction[]) => {
      const all = fans.map((f) => behave(f.mind, f.seed, time, reactions));
      const up = all.filter((m) => /clap(_low)?_open$/.test(m.from) && m.to.endsWith("_shut"));
      return { up: up.length, shut: up.filter((m) => m.mix > 0.85).length };
    };

    it("waits for the first note of the song, however long the announcement takes", () => {
      const singing = (time: number) =>
        fans.filter((f) => (behave(f.mind, f.seed, time, [stretch]).voice ?? 0) > 0.1).length;
      expect(singing(18)).toBe(0);
      expect(singing(20 + (30 * 60) / SONG.bpm)).toBeGreaterThan(100);
      const onBeat = together(20 + SONG_CLAPS[20]!, [stretch]);
      const offBeat = together(20 + SONG_CLAPS[20]! - 60 / SONG.bpm, [stretch]);
      expect(onBeat.shut / onBeat.up).toBeGreaterThan(0.75);
      expect(offBeat.shut / offBeat.up).toBeLessThan(0.1);
    });

    it("claps on the organ's beats, home fans only", () => {
      const on = together(11 + claps[8]!, [rally()]);
      const off = together(11 + claps[8]! + beat / 2, [rally()]);
      expect(on.up).toBeGreaterThan(60);
      expect(on.shut / on.up).toBeGreaterThan(0.75);
      expect(off.shut / off.up).toBeLessThan(0.1);
      const guests = fans.filter((f) => f.mind.supports === 0);
      for (const f of guests.slice(0, 50))
        expect(behave(f.mind, f.seed, 15, [rally()])).toEqual(behave(f.mind, f.seed, 15, []));
    });

    it("grows over the first six claps", () => {
      const counts = [0, 3, 6].map((n) => together(11 + claps[n]!, [rally()]).shut);
      expect(counts[1]).toBeGreaterThan(counts[0]! * 1.2);
      expect(counts[2]).toBeGreaterThan(counts[1]! * 1.1);
    });

    it("stops soon after the organ does", () => {
      const cut = rally({ until: 13 });
      expect(together(13, [cut]).up).toBeGreaterThan(30);
      expect(together(16, [cut]).shut).toBeLessThan(12);
      const after = { ...stretch, music: { ...song, until: 25 } };
      const standing = fans.filter((f) => onFeet(behave(f.mind, f.seed, 29, [after]).to));
      expect(standing).toHaveLength(0);
    });

    it("moves smoothly throughout", () => {
      for (const reactions of [[rally()], [rally({ until: 13 })], [stretch]]) {
        for (const f of fans.slice(0, 80)) {
          let last = behave(f.mind, f.seed, 10, reactions);
          for (let t = 10; t < 34; t += 1 / 60) {
            const next = behave(f.mind, f.seed, t, reactions);
            const same = next.from === last.from && next.to === last.to && next.from !== next.to;
            if (same && Math.abs(next.mix - last.mix) > 0.35) expect.fail(`jumped at ${t}`);
            last = next;
          }
        }
      }
    });
  });

  it("lifts nobody and loops nothing when motion is reduced", () => {
    for (const f of fans) {
      const a = behave(f.mind, f.seed, 14, [roar], true);
      const b = behave(f.mind, f.seed, 14.3, [roar], true);
      expect(a.lift).toBe(0);
      if (a.mix === 0 && b.mix === 0) expect(b.to).toBe(a.to);
    }
  });
});

describe("walkers", () => {
  const walkers = createWalkers(5, 1);

  it("sends out vendors and fans who move smoothly along their aisle", () => {
    expect(walkers.some((w) => w.vendor)).toBe(true);
    expect(walkers.some((w) => !w.vendor)).toBe(true);
    for (const w of walkers.slice(0, 8)) {
      expect(() => stepOf(w, -60)).not.toThrow();
      let last = stepOf(w, 0);
      for (let t = 0.05; t < 200; t += 0.05) {
        const s = stepOf(w, t);
        const steady =
          Math.hypot(s.x - last.x, s.z - last.z) < 0.08 && Math.abs(s.y - last.y) < 0.12;
        library.pose(s.from);
        library.pose(s.to);
        const turned = Math.atan2(Math.sin(s.yaw - last.yaw), Math.cos(s.yaw - last.yaw));
        if (!steady || Math.abs(turned) > 0.4) expect.fail(`walker jumped at ${t}`);
        last = s;
      }
    }
  });
});
