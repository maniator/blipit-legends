import "./inflate.testHelper";

import { readFileSync } from "node:fs";
import { type InstancedBufferGeometry, Mesh, PerspectiveCamera, Texture, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";

import type { QualityLevel, TeamLook } from "../../types";
import { buildSeats, handsNear } from "../stands";
import { seedOf } from "../variety";
import { createCrowd } from ".";
import { FLOATS } from "./batches";
import { plainFaces } from "./faces";
import { parseCrowd } from "./library";
import { seatCrowd } from "./people";

vi.mock("./letters", async () => {
  const three = await import("three");
  return { createLetters: () => new three.Texture() };
});

const file = readFileSync("public/broadcast/ballpark/crowd.bin");
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
const teams: readonly [TeamLook, TeamLook] = [
  { primary: "#1f4e8c", secondary: "#f2b632", home: false, abbreviation: "HAR" },
  { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" },
];
const library = await parseCrowd(bytes, plainFaces(1));
const open = (quality: QualityLevel) => createCrowd({ library, quality, teams, identity: "x" });

const cameraAt = (from: [number, number, number], to: [number, number, number], fov: number) => {
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 3000);
  camera.position.set(...from);
  camera.lookAt(...to);
  camera.updateMatrixWorld();
  return camera;
};
const pitching = cameraAt([6, 9, -125], [0, 1.4, 0], 9);
/** The outfield tracking shot, from its place among the seats behind home. */
const followingToLeft = cameraAt([0, 13, 16.5], [-45, 3, -90], 9);
const nearStands = cameraAt([3, 2.4, 14.5], [5.5, 3.1, 21.5], 22);

/** Everybody the viewer sees, or with 1 the lighter crowd of a second camera. */
const batchesOf = (crowd: ReturnType<typeof open>, set: 0 | 1 = 0) =>
  crowd.group.children[set]?.children ?? [];

/** Everything sent to the GPU this frame. */
const snapshot = (crowd: ReturnType<typeof open>): number[] =>
  batchesOf(crowd).flatMap((child) => {
    const g = (child as Mesh).geometry as InstancedBufferGeometry;
    const pose = g.getAttribute("pose") as unknown as { data: { array: Float32Array; stride: number } }; // prettier-ignore
    return Array.from(pose.data.array.slice(0, g.instanceCount * pose.data.stride));
  });
const triangles = (crowd: ReturnType<typeof open>, set: 0 | 1 = 0): number =>
  batchesOf(crowd, set).reduce((sum, child) => {
    const g = (child as Mesh).geometry as InstancedBufferGeometry;
    return sum + (g.index!.count / 3) * g.instanceCount;
  }, 0);

const POSES = ["clap_high_open", "stoop_left", "stoop_right", "ball_up"].map(library.pose);
/** How many are going for a ball: hands up, down on the floor or holding it. */
const chasing = (crowd: ReturnType<typeof open>): number => {
  const all = snapshot(crowd);
  let count = 0;
  for (let i = 0; i < all.length; i += FLOATS)
    if (POSES.includes(all[i + (all[i + 3]! > 0.5 ? 2 : 1)]!)) count++;
  return count;
};

// Thousands of seats and people take a while on a busy build machine.
vi.setConfig({ testTimeout: 300_000 });

describe("createCrowd", () => {
  it("fills the pitching camera's background with hundreds of people on every tier", () => {
    const load = (["low", "medium", "high", "ultra"] as const).map((quality) => {
      const crowd = open(quality);
      crowd.update(5, pitching);
      const people = crowd.shown.reduce((a, b) => a + b);
      const cost = { people, triangles: triangles(crowd) };
      crowd.dispose();
      return cost;
    });
    expect(load[0]!.people).toBeGreaterThan(800);
    expect(load[0]!.triangles).toBeLessThan(700_000);
    for (let i = 1; i < 4; i++) expect(load[i]!.people).toBeGreaterThan(load[i - 1]!.people);
  });

  it("caps the most detailed bodies and spends them on the closest people", () => {
    const crowd = open("high");
    crowd.update(5, nearStands);
    expect(crowd.shown[0]).toBeGreaterThan(40);
    expect(crowd.shown[0]).toBeLessThanOrEqual(120);
    crowd.dispose();
  });

  it("draws everyone in the picture and nobody behind a camera that sits in the stands", () => {
    const people = seatCrowd(buildSeats(), seedOf("crowd:x"), "high", teams);
    const crowd = open("high");
    crowd.update(5, followingToLeft);
    const drawn = new Set<number>();
    for (const child of batchesOf(crowd)) {
      const g = (child as Mesh).geometry as InstancedBufferGeometry;
      const pose = g.getAttribute("pose") as unknown as { data: { array: Float32Array; stride: number } }; // prettier-ignore
      for (let i = 0; i < g.instanceCount; i++) drawn.add(pose.data.array[i * pose.data.stride]!);
    }
    const visible = people.flatMap(({ seat }, i) => {
      const p = new Vector3(seat.x, seat.y + 0.8, seat.z).applyMatrix4(
        followingToLeft.matrixWorldInverse,
      );
      if (p.z >= 0) return [];
      p.applyMatrix4(followingToLeft.projectionMatrix);
      return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 ? [i] : [];
    });
    expect(visible.length).toBeGreaterThan(100);
    expect(visible.filter((i) => !drawn.has(i))).toEqual([]);
    expect(crowd.shown[0]).toBeLessThanOrEqual(120);
    expect(triangles(crowd)).toBeLessThan(2_000_000);
    crowd.dispose();
  });

  it("finds the right people again as soon as the camera pans", () => {
    const panned = cameraAt([0, 13, 16.5], [45, 3, -90], 9);
    const crowd = open("high");
    crowd.update(5, followingToLeft);
    crowd.update(5.001, panned);
    const after = [...crowd.shown];
    crowd.dispose();
    const fresh = open("high");
    fresh.update(5.001, panned);
    expect(after).toEqual([...fresh.shown]);
    fresh.dispose();
  });

  it("never swaps anyone's body back and forth while the lens drifts", () => {
    const crowd = open("high");
    const bodies = (): Map<number, number> => {
      const of = new Map<number, number>();
      batchesOf(crowd).forEach((child, batch) => {
        const g = (child as Mesh).geometry as InstancedBufferGeometry;
        const pose = g.getAttribute("pose") as unknown as { data: { array: Float32Array; stride: number } }; // prettier-ignore
        for (let i = 0; i < g.instanceCount; i++)
          of.set(pose.data.array[i * pose.data.stride]!, batch);
      });
      return of;
    };
    // The lens drifts, as it does in every shot. More people are near than get the best bodies.
    const swaps = new Map<number, number>();
    let before = new Map<number, number>();
    for (let k = 0; k < 40; k++) {
      crowd.update(5 + k / 20, cameraAt([k * 0.0007 - 4, 2, -1], [-14, 4, 2], 14 - k * 0.0013));
      const now = bodies();
      for (const [who, body] of now)
        if ((before.get(who) ?? body) !== body) swaps.set(who, (swaps.get(who) ?? 0) + 1);
      before = now;
    }
    // Coming closer may change someone's body once; it must not go back again.
    expect([...swaps].filter(([, times]) => times > 1)).toEqual([]);
    crowd.dispose();
  });

  it("gives every geometry a normal attribute, or three.js would shade it flat", () => {
    const crowd = open("low");
    for (const mesh of batchesOf(crowd)) {
      expect((mesh as Mesh).geometry.getAttribute("normal")).toBeDefined();
    }
    crowd.dispose();
  });

  it("freezes when the clock is paused and matches again after seeking back", () => {
    const crowd = open("low");
    crowd.update(20, nearStands);
    const first = snapshot(crowd);
    crowd.update(20, nearStands);
    expect(snapshot(crowd)).toEqual(first);
    crowd.react("roar", 1, 1);
    crowd.update(23, nearStands);
    expect(snapshot(crowd)).not.toEqual(first);
    // The roar lies ahead of this moment, so nobody has heard it yet.
    crowd.update(19, nearStands);
    crowd.update(20, nearStands);
    expect(snapshot(crowd)).toEqual(first);
    crowd.dispose();
  });

  it("holds still between reactions when motion is reduced", () => {
    const crowd = open("low");
    crowd.setReducedMotion(true);
    crowd.update(20, nearStands);
    const first = snapshot(crowd);
    crowd.update(31, nearStands);
    expect(snapshot(crowd)).toEqual(first);
    crowd.dispose();
  });

  it("films a light crowd for a second camera and leaves the viewer's alone", () => {
    const crowd = open("medium");
    crowd.update(20, nearStands);
    const before = snapshot(crowd);
    const restore = crowd.film(20, pitching);
    const [own, light] = crowd.group.children;
    expect([own!.visible, light!.visible]).toEqual([false, true]);
    expect(triangles(crowd, 1)).toBeGreaterThan(10_000);
    expect(triangles(crowd, 1)).toBeLessThan(140_000);
    restore();
    expect([own!.visible, light!.visible]).toEqual([true, false]);
    expect(snapshot(crowd)).toEqual(before);
    crowd.dispose();
  });

  it("shows a second camera whole people up close, and the same ones as it pans", () => {
    const crowd = open("medium");
    const close = cameraAt([0, 6, 0], [0, 6, 30], 4);
    crowd.film(20, close)();
    // Three levels for each body; the last is for people a few pixels tall.
    const used = batchesOf(crowd, 1).flatMap((child, k) => (child.visible ? [k % 3] : []));
    expect(used.length).toBeGreaterThan(5);
    expect(used).not.toContain(2);
    const filmedAt = (turn: number): Set<number> => {
      crowd.film(20, cameraAt([0, 6, 0], [turn, 6, -90], 40))();
      return new Set(
        batchesOf(crowd, 1).flatMap((child) => {
          const g = (child as Mesh).geometry as InstancedBufferGeometry;
          const pose = g.getAttribute("pose") as unknown as { data: { array: Float32Array; stride: number } }; // prettier-ignore
          return Array.from({ length: child.visible ? g.instanceCount : 0 }, (_, i) => pose.data.array[i * pose.data.stride]!); // prettier-ignore
        }),
      );
    };
    const before = filmedAt(0);
    const after = filmedAt(0.5);
    expect(before.size).toBeGreaterThan(300);
    expect([...before].filter((i) => after.has(i)).length).toBeGreaterThan(before.size * 0.9);
    crowd.dispose();
  });

  it("keeps its detail right when the camera moves while paused", () => {
    const crowd = open("high");
    crowd.update(20, nearStands);
    const near = [...crowd.shown];
    crowd.update(20, cameraAt([3, 2.4, 6.5], [5.5, 3.1, 21.5], 22));
    expect(crowd.shown).not.toEqual(near);
    crowd.dispose();
  });

  it("leaves a seat and the view from it clear, and fills it again afterwards", () => {
    const crowd = open("medium");
    crowd.update(5, nearStands);
    const full = crowd.shown.reduce((a, b) => a + b);
    const far = ({ x, z }: { x: number; z: number }) => Math.hypot(x - 5.5, z - 22);
    const seat = buildSeats().reduce((best, next) => (far(next) < far(best) ? next : best));
    crowd.keepClear([seat.x, seat.y, seat.z]);
    crowd.update(5, nearStands);
    const without = full - crowd.shown.reduce((a, b) => a + b);
    expect(without).toBeGreaterThan(0);
    expect(without).toBeLessThan(16);
    crowd.keepClear(null);
    crowd.update(5, nearStands);
    expect(crowd.shown.reduce((a, b) => a + b)).toBe(full);
    crowd.dispose();
  });

  it("gets up once for a ball at any speed, and sits down if it never comes", () => {
    const from: [number, number, number] = [0, 6, 0];
    const at = handsNear(44, -14)!;
    const watching = cameraAt(from, [...at], 12);
    /** Shares of people on their feet, frame by frame, with `rate` seconds of play in each. */
    const film = (rate: number, skipped = Infinity): number[] => {
      const crowd = open("medium");
      const up: number[] = [];
      const last = Math.min(26, 20.1 + 3.2 / rate);
      for (let time = 20, play = 0; time < last; time += 1 / 30, play += rate / 30) {
        const left = 3.2 - play;
        const coming = left > 0 && play < skipped;
        crowd.expect(coming ? { at: [...at], seconds: left / rate } : null);
        crowd.update(time, watching);
        up.push(chasing(crowd));
      }
      crowd.dispose();
      return up;
    };
    for (const rate of [0.5, 1, 1.1, 1.9]) {
      const up = film(rate).slice(0, Math.floor((3.2 / rate) * 30));
      // In slow motion this film ends before the ball lands.
      if (rate !== 0.5) expect(up.at(-1), `rate ${rate}`).toBeGreaterThan(5);
      up.forEach((count, i) => expect(count).toBeGreaterThanOrEqual(up[i - 1] ?? 0));
    }
    const skipped = film(1, 2.2);
    expect(skipped[Math.floor(3.2 * 30)]).toBe(0);
  });

  it("looks where it is told to", () => {
    const crowd = open("low");
    crowd.update(20, nearStands);
    const first = snapshot(crowd);
    crowd.setFocus([40, 20, -60]);
    crowd.update(21, nearStands);
    crowd.update(20, nearStands);
    expect(snapshot(crowd)).not.toEqual(first);
    crowd.setFocus(null);
    crowd.update(21, nearStands);
    crowd.update(20, nearStands);
    expect(snapshot(crowd)).toEqual(first);
    crowd.dispose();
  });

  it("claps along with a tune until it is stopped, and saves the song for the first note", () => {
    const claps = Array.from({ length: 20 }, (_, i) => i * 0.5);
    const rally = { startsIn: 0.5, seconds: 10, claps, sung: false };
    const at = (time: number, act: (crowd: ReturnType<typeof open>) => void): number[] => {
      const crowd = open("low");
      crowd.update(20, nearStands);
      act(crowd);
      crowd.update(time, nearStands);
      const seen = snapshot(crowd);
      crowd.dispose();
      return seen;
    };
    const idle = at(26, () => {});
    expect(at(26, (c) => c.keepTime(rally))).not.toEqual(idle);
    expect(
      at(26, (c) => {
        c.keepTime(rally);
        c.keepTime(null);
      }),
    ).toEqual(idle);
    const song = { startsIn: 8, seconds: 37, claps: [0.4, 0.8], sung: true };
    const announced = at(26, (c) => {
      c.keepTime(song);
      c.react("stretch", 1, null);
    });
    expect(announced).not.toEqual(at(26, (c) => c.react("stretch", 1, null)));
  });

  it("sings straight away when the sound is off and no music is ever announced", () => {
    const sing = (hush: boolean): number[] => {
      const crowd = open("low");
      crowd.update(20, nearStands);
      if (hush) crowd.keepTime(null);
      crowd.react("stretch", 1, null);
      crowd.update(26, nearStands);
      const seen = snapshot(crowd);
      crowd.update(20 + 26, nearStands);
      expect(snapshot(crowd)).not.toEqual(seen);
      crowd.dispose();
      return seen;
    };
    const quiet = open("low");
    quiet.update(26, nearStands);
    expect(sing(false)).not.toEqual(snapshot(quiet));
    expect(sing(true)).toEqual(sing(false));
    quiet.dispose();
  });
});
