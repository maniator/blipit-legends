import { REST_SKELETON, solvePose } from "@feat/broadcast/motion";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import { sampleActor, sampleRoot } from "@feat/broadcast/timeline/sampling";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { ActorTrack } from "@feat/broadcast/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { readFileSync } from "node:fs";
import path from "node:path";
import { type Bone, type Object3D, Quaternion, Texture, TextureLoader, Vector3 } from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { loadCharacterLibrary } from "./index";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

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

const paceOf = (track: ActorTrack, t: number) => {
  const [p, q] = [sampleRoot(track, t - 0.1).at, sampleRoot(track, t + 0.1).at];
  return Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2;
};
const bottomHand = ({ segments }: ActorTrack) => (segments[0]?.params.side === "L" ? "r" : "l");
const batOf = (root: Object3D): Object3D => {
  let bat: Object3D | null = null;
  root.traverse((o) => {
    if ((o as Bone).isBone && /^hand_[lr]$/.test(o.name)) {
      bat = o.children.find((c) => "isMesh" in c && c.visible) ?? bat;
    }
  });
  return bat!;
};

it("carries the bat without flicking it from side to side, on the biggest hitters", () => {
  let stage: Stage | null = null;
  const jumps: string[] = [];
  let turned = 0;
  for (const event of (playGame(7).events as PlayEvent[]).slice(0, 25)) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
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
  expect(turned).toBeGreaterThan(50);
  expect(jumps).toEqual([]);
});
