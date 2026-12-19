import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "unwinds a %s hitter from the planted leg through the trunk before the hands turn over",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const sign = handedness === "R" ? 1 : -1;
    try {
      for (const [id, approach] of [
        ["b1", "drive"],
        ["b2", "contact"],
        ["b3", "protect"],
        ["b4", "contact"],
      ] as const) {
        const actor = factory.createCharacter({
          id,
          name: "Hayes",
          number: 16,
          color: "#995533",
          role: "batter",
          handedness,
        });
        const { group } = actor;
        group.position.set(sign * 0.87, 0, -0.03);
        group.rotation.y = (-sign * Math.PI) / 2;
        const joint = (name: string) => group.getObjectByName(name)!;
        const angle = (name: string) => {
          const facing = joint(name).getWorldDirection(new Vector3());
          return Math.atan2(facing.z, -sign * facing.x);
        };
        const sample = (p: number) => {
          actor.setAnimation("swing", p, {
            hitting: { approach, location: [0, 1.04, 0.22] },
            barrel: "line",
          });
          group.updateMatrixWorld(true);
          const bat = joint("baseballBat");
          return {
            hips: angle("hips"),
            chest: angle("upperChest"),
            hands: bat.localToWorld(new Vector3(0, 0.055, 0)),
            barrel: bat.localToWorld(new Vector3(0, 0.68, 0)),
          };
        };
        const setup = sample(0);
        const load = sample(0.28);
        const plant = sample(0.39);
        const contact = sample(0.54);
        const extension = sample(0.66);
        expect.soft(load.chest, id + " coil").toBeLessThan(setup.chest - 0.11);
        expect.soft(plant.hips - plant.chest, id + " separation").toBeGreaterThan(0.16);
        expect.soft(contact.hips, id + " turn").toBeGreaterThan(contact.chest);
        expect.soft(extension.chest, id + " follow").toBeGreaterThan(extension.hips);
        expect.soft(extension.chest - extension.hips, id + " spine").toBeLessThan(0.57);
        // Bracket launch, impact and extension. The bat and hands must
        // keep travelling across those keys, even at two strikes.
        for (const phase of [0.44, 0.45, 0.54, 0.666]) {
          const a = sample(phase - 0.004);
          const b = sample(phase + 0.004);
          expect
            .soft(b.hands.distanceTo(a.hands), id + " hands at " + phase)
            .toBeGreaterThan(0.006);
          expect
            .soft(b.barrel.distanceTo(a.barrel), id + " bat at " + phase)
            .toBeGreaterThan(0.027);
        }
        expect(sample(0)).toEqual(setup);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);

it.each(["R", "L"] as const)(
  "plants a %s hitter's front cleat before impact while the rear toe pivots in place",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const stances = new Set<number>();
    const sign = handedness === "R" ? 1 : -1;
    try {
      for (const id of ["b1", "b2", "b3", "b4"]) {
        const actor = factory.createCharacter({
          id,
          name: "Hayes",
          number: 16,
          color: "#995533",
          role: "batter",
          handedness,
        });
        const group = actor.group;
        group.position.set(sign * 0.87, 0, -0.03);
        group.rotation.y = (-sign * Math.PI) / 2;
        const front = group.getObjectByName(sign === 1 ? "leftFoot" : "rightFoot")!;
        const rear = group.getObjectByName(sign === 1 ? "rightFoot" : "leftFoot")!;
        const sample = (t: number) => {
          actor.setAnimation("swing", t);
          group.updateMatrixWorld(true);
          return {
            front: front.getWorldPosition(new Vector3()),
            toe: rear.localToWorld(new Vector3(0, -0.08, 0.165)),
            hips: group.getObjectByName("hips")!.getWorldPosition(new Vector3()),
          };
        };
        const start = sample(0);
        stances.add(Math.round(start.front.x * 100));
        const raised = sample(0.2);
        expect(raised.front.y - start.front.y).toBeGreaterThan(0.045);
        expect(raised.hips.z).toBeLessThan(start.hips.z - 0.04);
        const step = sample(0.39);
        expect(step.front.z - start.front.z).toBeGreaterThan(0.033);
        for (const p of [0.4, 0.47, 0.54, 0.59, 0.69, 0.73, 0.54]) {
          const pose = sample(p);
          expect(pose.front.distanceTo(step.front)).toBeLessThan(0.003);
          const toe = pose.toe.sub(start.toe);
          expect(Math.hypot(toe.x, toe.z)).toBeLessThan(0.003);
        }
        expect(sample(0)).toEqual(start);
      }
      expect(stances.size).toBe(4);
    } finally {
      factory.dispose();
    }
  },
);
