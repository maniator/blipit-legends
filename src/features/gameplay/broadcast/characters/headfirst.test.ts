import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "extends the %s runner's palm, then transfers contact to the cleat",
  async (handedness) => {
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
        const joint = (name: string) =>
          actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
        function sample(p: number) {
          actor.setAnimation("slide", p, {
            slide: { style: "headfirst", stride: 0.83, onBag: true },
          });
          actor.group.updateMatrixWorld(true);
          return {
            hip: joint("hips"),
            head: joint("head"),
            foot: joint(lead + "Foot"),
            hand: joint(lead + "Finger3_2"),
          };
        }
        const contact = sample(0.72);
        expect(contact.hip.y).toBeLessThan(0.295);
        expect(contact.head.z - contact.hip.z).toBeGreaterThan(0.42);
        expect(contact.hand.z - contact.hip.z).toBeGreaterThan(0.87);
        expect(contact.hand.y).toBeGreaterThan(0.105);
        expect(contact.hand.y).toBeLessThan(0.18);
        expect(contact.foot.z).toBeLessThan(-1.62);
        let previous = sample(0.786).foot;
        let overlap = 0;
        // At the normal steal pace, .005 of recovery is roughly one
        // broadcast frame. The cleat should tuck under the body over
        // multiple frames and land beside the hand before it lifts.
        let furthest = 0;
        for (let i = 791; i <= 956; i += 5) {
          const { hand, foot } = sample(i / 1000);
          furthest = Math.max(furthest, foot.distanceTo(previous));
          previous = foot;
          const palm = Math.hypot(hand.x, hand.z) < 0.22 && hand.y < 0.19;
          const shoe = Math.hypot(foot.x, foot.z) < 0.22 && Math.abs(foot.y - 0.2) < 0.025;
          expect(palm || shoe, id + " transfer at " + i).toBe(true);
          if (palm && shoe) {
            expect(Math.abs(hand.x - foot.x)).toBeGreaterThan(0.13);
            overlap++;
          }
        }
        expect(furthest, id).toBeLessThan(0.175);
        expect(overlap).toBeGreaterThanOrEqual(2);
        const point = new Vector3();
        for (const p of [
          0, 0.08, 0.15, 0.19, 0.35, 0.46, 0.65, 0.72, 0.78, 0.81, 0.85, 0.88, 0.9, 0.92, 0.95,
          0.98,
        ]) {
          const { hand, foot } = sample(p);
          if (p >= 0.72) {
            const palmOnBag = Math.hypot(hand.x, hand.z) < 0.22 && hand.y < 0.19;
            const ankleOnBag = Math.hypot(foot.x, foot.z) < 0.22 && Math.abs(foot.y - 0.2) < 0.025;
            expect(palmOnBag || ankleOnBag, id + " contact at " + p).toBe(true);
          }
          let low = Infinity;
          actor.group.traverse((part) => {
            if (!(part instanceof SkinnedMesh)) return;
            for (let i = 0; i < part.geometry.attributes.position.count; i += 8)
              low = Math.min(
                low,
                part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld).y,
              );
          });
          expect(low, id + " ground at " + p).toBeGreaterThan(-0.025);
          expect(low, id + " elevation at " + p).toBeLessThan(0.045);
        }
        expect(sample(0.99).head.y).toBeGreaterThan(1.5);
        expect(sample(0.72)).toEqual(contact);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);
