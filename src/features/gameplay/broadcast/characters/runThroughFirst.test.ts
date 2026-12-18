import { type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BAG_SIZE, BAG_TOP, BASES } from "../model/field";
import { batterPose } from "../model/running";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "steps on the foul edge of first while running through it from the %s box",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const before = {
        ...game,
        handednessByTeam: [{ a0: side }, {}] as typeof game.handednessByTeam,
      };
      const play = event(before, game, { kind: "groundout", contact: "ground", forceBase: 1 });
      const batter = play.before.players.find((p) => p.role === "batter")!;
      expect(batter.handedness).toBe(side);
      const actor = factory.createCharacter(batter);
      const ankle = actor.group.getObjectByName("leftFoot")!;
      const [x, , z] = BASES[1];
      const shoe = actor.group.getObjectByName("Footwear") as SkinnedMesh;
      const v = new Vector3();
      const foot = (phase: number) => {
        const p = batterPose(play, batter, phase);
        expect(p.motion).toBe("run");
        actor.group.position.fromArray(p.position);
        actor.group.rotation.y = p.heading;
        actor.setAnimation(p.motion, p.motionProgress, p.hands, p.strideWeight);
        actor.group.updateMatrixWorld(true);
        return ankle.getWorldPosition(new Vector3());
      };
      const at = foot(0.98);
      let low = Infinity;
      for (let i = 0; i < shoe.geometry.attributes.position.count; i++) {
        shoe.getVertexPosition(i, v).applyMatrix4(shoe.matrixWorld);
        const dx = v.x - x,
          dz = v.z - z;
        if (Math.abs(dx) + Math.abs(dz) < BAG_SIZE * Math.SQRT1_2) low = Math.min(low, v.y);
      }
      expect(Math.abs(low - BAG_TOP)).toBeLessThan(0.008);
      for (const phase of [0.977, 0.979, 0.982, 0.985, 0.98]) {
        expect(foot(phase).distanceTo(at)).toBeLessThan(0.008);
      }
      expect(foot(0.999).distanceTo(at)).toBeGreaterThan(0.52);
    } finally {
      factory.dispose();
    }
  },
);
