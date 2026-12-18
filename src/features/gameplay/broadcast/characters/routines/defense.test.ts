import { type Object3D, Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createBroadcastSnapshot, sampleBroadcastIdle } from "../../model";
import type { Routine, RoutineFrame } from "../../model/routines";
import { game } from "../../model/transitionFixtures.testHelpers";
import { ActorPool } from "../../renderer/actorPool";
import { loadCharacterFactory } from "../index";
import { loadExport, mockPlayerTextures } from "../rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "coordinates bare hand, real ball, glove, feet and gaze for %s fielders",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    const snapshot = createBroadcastSnapshot({
      ...game,
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["a7", null, null],
    });
    const frame = sampleBroadcastIdle(snapshot);
    const sign = handedness === "R" ? 1 : -1;
    const side = handedness === "R" ? "right" : "left";
    const byName = (a: Object3D, name: string) => a.getObjectByName(name)!;
    try {
      for (const role of ["pitcher", "catcher", "umpire", "fielder", "runner"] as const) {
        const player = { ...frame.players.find((a) => a.role === role)!, handedness };
        const sample = (kind: Routine["kind"], time: number) => {
          const posed: RoutineFrame = {
            ...frame,
            players: [{ ...player, routine: { kind, time, target: [-30, 1, 13] } }],
          };
          const ball = pool.update(posed, 0);
          scene.updateMatrixWorld(true);
          const group = scene.children[0];
          const get = (name: string) => byName(group, name).getWorldPosition(new Vector3());
          const finger = get(side + "Finger3_1");
          return {
            group,
            finger,
            ball,
            head: byName(group, "head"),
            foot: get("leftFoot"),
            hips: get("hips"),
            chest: get("upperChest"),
          };
        };
        const neutral = sample("shift", 0);
        if (role === "pitcher" || role === "catcher" || role === "umpire") {
          const { head, finger } = sample(role === "pitcher" ? "cap" : "mask", 0.5);
          const fitting = head.localToWorld(
            role === "pitcher"
              ? new Vector3(-sign * 0.04, 0.065, 0.169)
              : new Vector3(-sign * 0.093, 0.028, 0.114),
          );
          expect(fitting.distanceTo(finger), role).toBeLessThan(0.095);
        }
        if (role === "pitcher") {
          const { group, ball } = sample("grip", 0.5);
          const palm = byName(group, "throwingPalm").localToWorld(new Vector3(0, 0.099, 0.055));
          expect(palm.distanceTo(new Vector3(...ball))).toBeLessThan(0.01);
          expect(sample("grip", 1).ball).toEqual(frame.ball);
          expect(sample("sign", 0.5).head.rotation.x).toBeGreaterThan(0.08);
          expect(sample("mound", 0.5).head.rotation.x).toBeGreaterThan(0.25);
        } else if (role === "catcher") {
          const signaled = sample("signal", 0.5);
          expect(signaled.finger.y).toBeLessThan(signaled.chest.y - 0.27);
          expect(Math.abs(signaled.finger.x)).toBeLessThan(0.17);
        } else if (role === "fielder") {
          const { group, finger } = sample("glove", 0.5);
          const pocket = byName(group, "fieldingGlove").localToWorld(new Vector3(0, 0.105, 0.083));
          expect(finger.distanceTo(pocket)).toBeLessThan(0.115);
          expect(sample("stretch", 0.5).finger.y).toBeGreaterThan(neutral.finger.y + 0.19);
          const shifted = sample("shift", 0.5);
          expect(shifted.hips.distanceTo(neutral.hips)).toBeGreaterThan(0.08);
          expect(shifted.foot.distanceTo(neutral.foot)).toBeLessThan(0.01);
        } else if (role === "runner") {
          expect(Math.abs(sample("check-coach", 0.5).head.parent!.rotation.y)).toBeGreaterThan(
            0.32,
          );
          expect(sample("check-coach", 1).hips.distanceTo(neutral.hips)).toBeLessThan(0.001);
        }
      }
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);
