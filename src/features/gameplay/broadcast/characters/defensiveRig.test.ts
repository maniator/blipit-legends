import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BAG_SIZE, BAG_TOP, BASES } from "../model/field";
import type { Vec3 } from "../model/types";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "tracks a visible fly and holds first base on a %s-handed stretch",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const sign = handedness === "L" ? -1 : 1;
    const side = sign === 1 ? "right" : "left";
    const lead = sign === 1 ? "left" : "right";
    try {
      const actor = factory.createCharacter({
        role: "fielder",
        id: "first",
        name: "First",
        handedness,
        color: "#aabbcc",
        number: 4,
      });
      const joint = (name: string) => actor.group.getObjectByName(name)!;
      const position = (name: string) => joint(name).getWorldPosition(new Vector3());
      actor.setAnimation("idle", 0);
      const hip = position("hips").y;
      const idleHand = position(side + "Hand").y;
      actor.setAnimation("idle", 0, undefined, 1, { role: "read", ready: 1 });
      expect(position("hips").y).toBeLessThan(hip - 0.05);
      actor.setAnimation("run", 0.2, undefined, 1, {
        role: "pursuit",
        track: [-8, 15, 3],
        signal: 1,
      });
      const look = joint("neck").rotation.clone();
      expect(look.x).toBeLessThan(-0.5);
      expect(look.y).toBeLessThan(-0.8);
      expect(position(side + "Hand").y).toBeGreaterThan(idleHand + 0.75);
      actor.setAnimation("run", 0.2, undefined, 1, { role: "pursuit", track: [8, 15, 3] });
      expect(joint("neck").rotation.y).toBeGreaterThan(0.8);
      const beforeSignal = position(side + "Forearm");
      actor.setAnimation("run", 0.2, undefined, 1, {
        role: "pursuit",
        track: [8, 15, 3],
        signal: 0.001,
      });
      expect(position(side + "Forearm").distanceTo(beforeSignal)).toBeLessThan(0.01);
      actor.setAnimation("run", 0.2, undefined, 1, {
        role: "pursuit",
        track: [-8, 15, 3],
        signal: 1,
      });
      expect(joint("neck").rotation.toArray()).toEqual(look.toArray());

      const bag = new Vector3(...BASES[1]);
      actor.group.rotation.y = 0.82;
      actor.group.position
        .copy(bag)
        .add(new Vector3(-sign * 0.1, 0, 0.29).applyQuaternion(actor.group.quaternion));
      const glove: Vec3 = actor.group.localToWorld(new Vector3(sign * 0.1, 1.1, 0.865)).toArray();
      for (const stretch of [0.1, 0.4, 0.75, 1, 0.65, 0.5, 1]) {
        actor.setAnimation("catch", 0.5, { glove, holding: "glove" }, 1, {
          role: "cover",
          stretch,
          bag: BASES[1],
        });
        expect(position(lead + "Foot").y).toBeGreaterThan(0.065);
        expect(position(lead + "Foot").y).toBeLessThan(0.1);
        if (stretch >= 0.4) expect(position(side + "Foot").y).toBeGreaterThan(BAG_TOP + 0.066);
      }
      expect(position(side + "Foot").distanceTo(bag.clone().setY(BAG_TOP))).toBeLessThan(0.16);
      // Check actual cleat vertices inside the rotated square. An ankle
      // close to the bag center can still put the entire sole inside it.
      const shoe = joint("Footwear") as SkinnedMesh;
      actor.group.updateMatrixWorld(true);
      const point = new Vector3();
      let low = Infinity;
      for (let i = 0; i < shoe.geometry.attributes.position.count; i++) {
        shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld).sub(bag);
        if (Math.abs(point.x) + Math.abs(point.z) <= BAG_SIZE / Math.SQRT2)
          low = Math.min(low, point.y);
      }
      expect(Math.abs(low - BAG_TOP)).toBeLessThan(0.009);
      expect(position(lead + "Foot").distanceTo(bag)).toBeGreaterThan(1);
      expect(new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...glove))).toBeLessThan(
        0.008,
      );
    } finally {
      factory.dispose();
    }
  },
);
