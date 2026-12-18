import { Line3, Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { sampleFieldTransition } from "../model";
import { game, sequence } from "../model/transitionFixtures.testHelpers";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "carries the bat with the %s hand only during the approach",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter({
        id: "a1",
        name: "Taylor",
        role: "batter",
        handedness,
        color: "#118899",
        number: 2,
      });
      actor.group.position.set(-8.3, 0, 1.7);
      actor.group.rotation.y = -0.96;
      const bat = actor.group.getObjectByName("baseballBat")!;
      const side = handedness === "L" ? "left" : "right";
      const finger = actor.group.getObjectByName(side + "Finger3_1")!;
      const skull = actor.group.getObjectByName("head")!;
      for (const action of ["walk", "run"] as const) {
        for (let i = 0; i <= 18; i++) {
          actor.setAnimation(action, i / 18, { carryBat: true });
          actor.group.updateMatrixWorld(true);
          expect(bat.visible).toBe(true);
          const knuckle = bat.worldToLocal(finger.getWorldPosition(new Vector3()));
          expect(knuckle.y).toBeGreaterThan(0);
          expect(knuckle.y).toBeLessThan(0.23);
          expect(Math.hypot(knuckle.x, knuckle.z)).toBeLessThan(0.085);
          const head = skull.localToWorld(new Vector3(0, 0.044, 0.034));
          const axis = new Line3(
            bat.getWorldPosition(new Vector3()),
            bat.localToWorld(new Vector3(0, 0.84, 0)),
          );
          expect(
            axis.closestPointToPoint(head, true, new Vector3()).distanceTo(head),
          ).toBeGreaterThan(0.19);
        }
        actor.setAnimation(action, 0.4);
        expect(bat.visible).toBe(false);
      }
    } finally {
      factory.dispose();
    }
  },
);

it.each(["L", "R"] as const)(
  "keeps a %s warmup swing local and reaches the actual helmet visor",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      id: "a1",
      name: "Taylor",
      role: "batter",
      handedness,
      color: "#118899",
      number: 2,
    });
    try {
      const sign = handedness === "L" ? -1 : 1;
      actor.group.position.set(sign * 12.1, 0, -1.1);
      actor.group.rotation.y = -sign * 0.68;
      const joint = (name: string) => actor.group.getObjectByName(name)!;
      const bat = joint("baseballBat");
      const origin = actor.group.position;
      const start = new Vector3();
      for (let step = 0; step <= 24; step++) {
        actor.setAnimation("practice", step / 24);
        actor.group.updateMatrixWorld(true);
        const tip = bat.localToWorld(new Vector3(0, 0.82, 0));
        expect(tip.distanceTo(origin)).toBeLessThan(2.6);
        if (!step) start.copy(tip);
        if (step === 13) expect(tip.distanceTo(start)).toBeGreaterThan(1);
        for (const side of ["left", "right"]) {
          const finger = joint(side + "Finger3_1").getWorldPosition(new Vector3());
          const hand = bat.worldToLocal(finger);
          expect(Math.hypot(hand.x, hand.z)).toBeLessThan(0.1);
        }
      }
      actor.setAnimation("adjust-helmet", 0.52, { carryBat: true });
      actor.group.updateMatrixWorld(true);
      const brim = joint("head").localToWorld(new Vector3(sign * 0.05, 0.073, 0.177));
      const finger = joint((handedness === "L" ? "right" : "left") + "Finger3_1");
      expect(finger.getWorldPosition(new Vector3()).distanceTo(brim)).toBeLessThan(0.08);
      // Replay the visor-to-grip boundary on the real mirrored skeleton.
      const arm = ["leftHand", "rightHand", "leftForearm", "rightForearm"].map(joint);
      const positions = () => arm.map((bone) => bone.getWorldPosition(new Vector3()));
      actor.setAnimation("adjust-helmet", 1, { carryBat: true });
      let previous = positions();
      for (let step = 0; step <= 40; step++) {
        actor.setAnimation("settle", step / 40);
        const current = positions();
        current.forEach((point, i) => {
          expect(point.distanceTo(previous[i]), arm[i].name + " at step " + step).toBeLessThan(
            step === 0 ? 0.003 : 0.098,
          );
        });
        previous = current;
      }
      actor.setAnimation("settle", 1);
      const settled = bat.localToWorld(new Vector3(0, 0.82, 0));
      actor.setAnimation("prepare", 0);
      expect(settled.distanceTo(bat.localToWorld(new Vector3(0, 0.82, 0)))).toBeLessThan(0.001);
    } finally {
      factory.dispose();
    }
  },
);

it("brings winning teammates' bare hands together without spawning a ball", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  const scene = new Scene();
  const pool = new ActorPool(scene, factory);
  const ceremony = sequence(
    { ...game, inning: 9, atBat: 1 },
    {
      ...game,
      inning: 9,
      atBat: 1,
      score: [2, 1],
      gameOver: true,
    },
  );
  try {
    for (let column = 0; column < 3; column++) {
      const frame = sampleFieldTransition(ceremony, (4.4 + column * 0.3) / 9);
      expect(pool.update(frame, 0)).toEqual(frame.ball);
      const palm = (index: number) =>
        scene.children[index]
          .getObjectByName("throwingPalm")!
          .localToWorld(new Vector3(0, 0.099, 0.055));
      expect(palm(column * 2).distanceTo(palm(column * 2 + 1))).toBeLessThan(0.05);
    }
  } finally {
    pool.dispose();
    factory.dispose();
  }
});
