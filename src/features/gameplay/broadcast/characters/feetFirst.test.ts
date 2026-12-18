import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BAG_TOP, INFIELD_HEIGHT } from "../model/field";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  ["L", false],
  ["R", false],
  ["L", true],
  ["R", true],
] as const)(
  "folds the trailing leg and rolls the %s runner upright without losing contact (hook %s)",
  async (handedness, hook) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const id of ["a2", "actor-126", "short"]) {
        const actor = factory.createCharacter({
          role: "runner",
          id,
          name: "Hunt",
          number: 8,
          color: "#771166",
          handedness,
        });
        const lead = handedness === "L" ? "right" : "left";
        const rear = handedness === "L" ? "left" : "right";
        const joint = (name: string) =>
          actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
        function sample(p: number, onBag = true) {
          actor.setAnimation("slide", p, {
            slide: { style: "feet-first", stride: 0.83, onBag, hook },
          });
          actor.group.updateMatrixWorld(true);
          return {
            hip: joint("hips"),
            head: joint("head"),
            foot: joint(lead + "Foot"),
            toe: joint(lead + "Toe"),
            hand: joint(lead + "Hand"),
            trail: joint(rear + "Foot"),
            knee: joint(rear + "Shin"),
          };
        }
        const point = new Vector3();
        const contact = sample(0.72);
        expect(contact.head.z).toBeLessThan(contact.hip.z - 0.35);
        expect(contact.foot.distanceTo(contact.hip)).toBeGreaterThan(0.69);
        if (hook) {
          const sign = handedness === "R" ? 1 : -1;
          const wide = sample(0.53);
          expect(wide.foot.x * sign).toBeLessThan(-0.29);
          expect(contact.hip.x * sign).toBeLessThan(-0.31);
          expect((contact.foot.x - wide.foot.x) * sign).toBeGreaterThan(0.3);
          expect(Math.abs(sample(0.96).hip.x)).toBeLessThan(0.12);
        } else expect(contact.foot.z - contact.hip.z).toBeGreaterThan(0.69);
        expect(contact.toe.y - contact.foot.y).toBeGreaterThan(0.1);
        expect(contact.hip.y).toBeLessThan(0.16);
        expect(contact.trail.z).toBeLessThan(-0.38);
        expect(Math.abs(contact.knee.x)).toBeGreaterThan(0.35);
        expect(contact.hand.y).toBeGreaterThan(0.37);
        expect(sample(0.765).head.z - contact.head.z).toBeGreaterThan(0.09);
        let priorKnee = sample(0.18).knee;
        for (let n = 18; n <= 100; n++) {
          const p = n / 100;
          const { foot, knee } = sample(p);
          if (p >= 0.72) {
            expect(Math.hypot(foot.x, foot.z), id + " heel at " + p).toBeLessThan(0.084);
            expect(Math.abs(foot.y - 0.203), id + " bag at " + p).toBeLessThan(0.023);
          }
          // After contact the final 28% spans the whole recovery.
          expect(knee.distanceTo(priorKnee), id + " flexion at " + p).toBeLessThan(
            p <= 0.72 ? 0.06 : 0.09,
          );
          priorKnee = knee;
          let low = Infinity;
          actor.group.traverse((mesh) => {
            if (!(mesh instanceof SkinnedMesh)) return;
            for (let i = 0; i < mesh.geometry.attributes.position.count; i += 9) {
              low = Math.min(
                low,
                mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y,
              );
            }
          });
          expect(low, id + " below ground at " + p).toBeGreaterThan(-0.025);
          expect(low, id + " floating at " + p).toBeLessThan(0.036);
        }
        expect(sample(1).head.y).toBeGreaterThan(1.43);
        const out = sample(0.72, false);
        expect(out.foot.y - INFIELD_HEIGHT).toBeCloseTo(contact.foot.y - BAG_TOP, 3);
        expect(out.foot.z).toBeLessThan(0);
        expect(sample(0.72)).toEqual(contact);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);
