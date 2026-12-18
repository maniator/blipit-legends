import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "grounds a %s slide and sits up with the lead heel on the bag",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      role: "runner",
      id: "a2",
      name: "Hunt",
      number: 8,
      color: "#771166",
      handedness,
    });
    try {
      const { group } = actor;
      const point = new Vector3();
      const joint = (name: string) => group.getObjectByName(name)!.getWorldPosition(new Vector3());
      const heights: number[] = [];
      for (let step = 0; step <= 14; step++) {
        actor.setAnimation("slide", 0.72 + step * 0.02);
        group.updateMatrixWorld(true);
        const heel = joint(handedness === "L" ? "rightFoot" : "leftFoot");
        expect(Math.hypot(heel.x, heel.z)).toBeLessThan(0.01);
        expect(heel.y).toBeLessThan(0.12);
        expect(joint("hips").y).toBeLessThan(0.13);
        heights.push(joint("head").y);
        let low = Infinity;
        group.traverse((m) => {
          if (!(m instanceof SkinnedMesh)) return;
          m.skeleton.update();
          const count = m.geometry.getAttribute("position").count;
          for (let i = 0; i < count; i += 5) {
            m.getVertexPosition(i, point).applyMatrix4(m.matrixWorld);
            low = Math.min(low, point.y);
          }
        });
        expect(low).toBeGreaterThan(-0.025);
        expect(low).toBeLessThan(0.035);
      }
      expect(heights.at(-1)!).toBeGreaterThan(heights[0] + 0.09);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
