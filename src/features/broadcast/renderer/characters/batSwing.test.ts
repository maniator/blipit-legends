import { REST_SKELETON, solvePose } from "@feat/broadcast/motion";
import { bottomHand, paceOf } from "@feat/broadcast/renderer/scene/ActorPool";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import { sampleActor } from "@feat/broadcast/timeline/sampling";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { ActorTrack } from "@feat/broadcast/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { readFileSync } from "node:fs";
import path from "node:path";
import { type Bone, type Object3D, Quaternion, Texture, TextureLoader, Vector3 } from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { loadCharacterLibrary } from "./index";

// Many plays at sixty pictures a second take a while on a busy machine.
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const FOLDER = path.resolve("public/broadcast/characters");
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

const batOf = (root: Object3D): Object3D => {
  let bat: Object3D | null = null;
  root.traverse((o) => {
    if ((o as Bone).isBone && /^hand_[lr]$/.test(o.name)) {
      bat = o.children.find((c) => "isMesh" in c && c.visible) ?? bat;
    }
  });
  return bat!;
};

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
  // Enough pictures in which the thigh really pushed the bat aside. Slimmer legs do so less often.
  expect(turned).toBeGreaterThan(20);
  expect(jumps).toEqual([]);
});
