import { getMotionInfo, REST_SKELETON, sampleMotion, solvePose } from "@blipit/scene3d/motion";
import { loadCharacterLibrary } from "@blipit/scene3d/renderer/characters";
import { gripOffset } from "@blipit/scene3d/renderer/characters/character";
import { batOf } from "@blipit/scene3d/renderer/characters/hands.testHelper";
import { bottomHand, sampleActor } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { paceOf } from "@feat/broadcast/renderer/scene/ActorPool";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { readFileSync } from "node:fs";
import path, { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Object3D, Quaternion, Texture, TextureLoader, Vector3 } from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

// Many plays at sixty pictures a second take a while on a busy machine.
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const FOLDER = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../packages/scene3d/public/broadcast/characters",
);
const FRAME = 1 / 60;
/** Radians in one picture that a correction may add to the movement's own turn. */
const LARGEST_JUMP = 0.08;
const BIG = { height: 1.04, heavy: 0.4, lean: 0, power: 0.7 };

let library: Awaited<ReturnType<typeof loadCharacterLibrary>>;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  library = await loadCharacterLibrary({ quality: "high", baseUrl: "/" });
});
afterAll(() => {
  library.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("carries the bat without flicking it from side to side, on the biggest hitters", async () => {
  let stage: Stage | null = null;
  const jumps: string[] = [];
  let turned = 0;
  for (const event of (playGame(7).events as PlayEvent[]).slice(0, 25)) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    await takeTurn();
    for (const track of script.actors as ActorTrack[]) {
      if (track.equipment.batUntil === undefined) continue;
      const character = library.create({
        id: "big", role: "batter", team: "home", throws: track.throws, physique: BIG, head: "helmet",
      } as unknown as Parameters<typeof library.create>[0]); // prettier-ignore
      let before: { asked: Vector3; got: Vector3; parent: Object3D | null } | null = null;
      for (let t = 0; t < Math.min(script.duration, track.equipment.batUntil); t += FRAME) {
        const { pose, hasBat } = sampleActor(track, t);
        if (!hasBat || !pose.batDir) {
          before = null;
          continue;
        }
        character.applyPose(solvePose(pose, REST_SKELETON));
        character.setBat(pose.batDir, bottomHand(track), { time: t, pace: paceOf(track, t) });
        character.object.updateMatrixWorld(true);
        const bat = batOf(character.object);
        const got = new Vector3(0, 1, 0).applyQuaternion(bat.getWorldQuaternion(new Quaternion()));
        const asked = new Vector3(...pose.batDir).normalize();
        if (got.angleTo(asked) > 0.02) turned++;
        if (before && before.parent === bat.parent) {
          const jump = got.angleTo(before.got) - asked.angleTo(before.asked);
          if (jump > LARGEST_JUMP)
            jumps.push(`#${event.seq} ${track.role} ${t.toFixed(2)} ${jump.toFixed(2)}`);
        }
        before = { asked, got, parent: bat.parent };
      }
      character.dispose();
    }
  }
  // Not many are left: arms now keep a carried bat clear by themselves, and slimmer legs help.
  expect(turned).toBeGreaterThan(15);
  expect(jumps).toEqual([]);
});

/** Degrees that a finger joint may turn from one picture to the next. */
const FASTEST = 14;
const FINGER = /^(thumb|index|middle|ring|pinky)_\d_[lr]$/;

/** Every finger joint of a character whose turn since the last picture is too fast. */
const fingerWatch = (root: Object3D) => {
  const joints: { bone: Object3D; before: Quaternion | null }[] = [];
  root.traverse((bone) => FINGER.test(bone.name) && joints.push({ bone, before: null }));
  return (): string[] =>
    joints.flatMap((joint) => {
      const turned = joint.before
        ? (joint.before.angleTo(joint.bone.quaternion) * 180) / Math.PI
        : 0;
      joint.before = joint.bone.quaternion.clone();
      return turned > FASTEST ? [`${joint.bone.name} ${turned.toFixed(0)}`] : [];
    });
};

const hitter = (throws: "L" | "R") =>
  library.create({
    id: "hitter", role: "batter", team: "home", throws, physique: BIG, head: "helmet",
  } as unknown as Parameters<typeof library.create>[0]); // prettier-ignore

it("opens and closes the fingers without a snap, the bat dropped, thrown aside or let go", async () => {
  let stage: Stage | null = null;
  const snaps: string[] = [];
  let [drops, swings] = [0, 0];
  for (const event of (playGame(42).events as PlayEvent[]).slice(0, 160)) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    const track = (script.actors as ActorTrack[]).find(({ role }) => role === "batter");
    const until = track?.equipment.batUntil;
    if (!track || until === undefined) continue;
    const swing = track.segments.find(({ motion }) => motion === "bat_swing");
    const windows: [number, number][] = [];
    if (until < script.duration) windows.push([until - 0.2, until + 0.4]);
    // The top hand comes off late in a swing or while recovering from it.
    if (swing && swings++ < 12) windows.push([swing.t0, swing.t1 + 1.2]);
    if (until < script.duration) drops++;
    await takeTurn();
    for (const [from, to] of windows) {
      const character = hitter(track.throws);
      const watch = fingerWatch(character.object);
      for (let t = from; t < Math.min(to, script.duration); t += FRAME) {
        const { pose, hasBat } = sampleActor(track, t);
        character.applyPose(solvePose(pose, REST_SKELETON));
        const carry = { time: t, pace: hasBat ? paceOf(track, t) : 0 };
        character.setBat(hasBat ? pose.batDir : null, bottomHand(track), carry);
        for (const snap of watch()) snaps.push(`#${event.seq} ${snap} at ${t.toFixed(2)}`);
      }
      character.dispose();
    }
  }
  expect(drops).toBeGreaterThan(10);
  expect(swings).toBeGreaterThan(10);
  expect(snaps).toEqual([]);
});

it.each(["R", "L"] as const)("slides the top hand up for a bunt without a snap, %s", (side) => {
  const { duration } = getMotionInfo("bat_bunt");
  const character = hitter(side);
  const watch = fingerWatch(character.object);
  const snaps: string[] = [];
  for (let t = 0; t < duration; t += FRAME) {
    const pose = sampleMotion("bat_bunt", t, { side });
    character.applyPose(solvePose(pose, REST_SKELETON));
    character.setBat(pose.batDir, side === "R" ? "l" : "r", { time: t, pace: 0 });
    for (const snap of watch()) snaps.push(`${snap} at ${t.toFixed(2)}`);
  }
  character.dispose();
  expect(snaps).toEqual([]);
});

it("leaves the bat in the top hand while both have it, however low it points", async () => {
  let stage: Stage | null = null;
  const off: string[] = [];
  let low = 0;
  for (const event of (playGame(42).events as PlayEvent[]).slice(0, 60)) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    await takeTurn();
    for (const track of script.actors as ActorTrack[]) {
      const until = Math.min(script.duration, track.equipment.batUntil ?? 0);
      const parts = track.segments.filter(({ motion }) => /^bat_(loosen|step_in)$/.test(motion));
      if (!parts.length) continue;
      const character = hitter(track.throws);
      const bottom = bottomHand(track);
      const top = bottom === "l" ? "r" : "l";
      const gripAt = (side: "l" | "r"): Vector3 =>
        character.object.getObjectByName(`hand_${side}`)!.localToWorld(gripOffset(side));
      for (const { t0, t1 } of parts)
        for (let t = t0; t < Math.min(t1, until); t += FRAME * 2) {
          const { pose } = sampleActor(track, t);
          if (!pose.batDir) continue;
          character.applyPose(solvePose(pose, REST_SKELETON));
          character.setBat(pose.batDir, bottom, { time: t, pace: paceOf(track, t) });
          character.object.updateMatrixWorld(true);
          const upper = gripAt(top).sub(gripAt(bottom));
          const from = (handle: Vector3): number => upper.clone().cross(handle).length();
          if (from(new Vector3(...pose.batDir).normalize()) > 0.01 || upper.length() > 0.2)
            continue;
          if (pose.batDir[1] < 0) low++;
          const turn = batOf(character.object).getWorldQuaternion(new Quaternion());
          const apart = from(new Vector3(0, 1, 0).applyQuaternion(turn));
          if (apart > 0.015) off.push(`#${event.seq} ${t.toFixed(2)} ${(apart * 100).toFixed(1)}`);
        }
      character.dispose();
    }
  }
  expect(low).toBeGreaterThan(100);
  expect(off).toEqual([]);
});
