import { type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BAG_SIZE, BAG_TOP, BASES, INFIELD_HEIGHT } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "plants one %s runner cleat on each pad while the other loads on dirt",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const play = event(
      { ...game, baseLayout: [1, 1, 1], baseRunnerIds: ["F230", "Cho", "Hunt"] },
      {
        ...game,
        baseLayout: [0, 1, 1],
        baseRunnerIds: [null, "F230", "Cho"],
        score: [1, 0],
        outs: 1,
      },
      { kind: "flyout", contact: "deep" },
    );
    try {
      for (const runner of play.before.players.filter((p) => p.role === "runner")) {
        runner.handedness = handedness;
        const actor = factory.createCharacter(runner);
        const shoe = actor.group.getObjectByName("Footwear") as SkinnedMesh;
        const point = new Vector3();
        const bag = new Vector3(...BASES[runner.base!]);
        try {
          for (const p of [
            0.45, 0.49, 0.54, 0.56, 0.58, 0.63, 0.66, 0.67, 0.676, 0.685, 0.688, 0.691, 0.693,
            0.695, 0.697, 0.7, 0.71,
          ]) {
            const frame = sampleBroadcastPlay(play, p);
            const pose = frame.players.find((a) => a.id === runner.id)!;
            actor.group.position.fromArray(pose.position);
            actor.group.rotation.y = pose.heading;
            actor.setAnimation(pose.motion, pose.motionProgress, pose.hands, pose.strideWeight);
            actor.group.updateMatrixWorld(true);
            let pad = Infinity,
              dirt = Infinity;
            for (let i = 0; i < shoe.geometry.attributes.position.count; i++) {
              shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld).sub(bag);
              if ((Math.abs(point.x) + Math.abs(point.z)) * Math.SQRT1_2 <= BAG_SIZE / 2)
                pad = Math.min(pad, point.y - BAG_TOP);
              else dirt = Math.min(dirt, point.y);
            }
            const label = "base " + runner.base + " at " + p;
            expect(pad, label).toBeGreaterThan(-0.004);
            expect(dirt, label).toBeGreaterThan(-0.006);
            // Keep the pivot on the pad from the return until the first
            // step, with the other foot at dirt level in front of it.
            if (p >= 0.63 && p <= 0.688) {
              expect(pad, label).toBeLessThan(0.005);
              expect(dirt - INFIELD_HEIGHT, label).toBeGreaterThan(-0.004);
              expect(dirt - INFIELD_HEIGHT, label).toBeLessThan(0.008);
            }
          }
        } finally {
          actor.dispose();
        }
      }
    } finally {
      factory.dispose();
    }
  },
);
