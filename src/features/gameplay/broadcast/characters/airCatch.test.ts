import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { distanceXZ, headingTo, HOME } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import type { BroadcastPlay } from "../model/types";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "leads with the mitt on a dive and runs through an over-the-shoulder catch (%s)",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      role: "fielder",
      id: "pursuer",
      name: "Outfielder",
      handedness,
      color: "#490b2e",
      number: 7,
    });
    const joint = (name: string) =>
      actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    const free = handedness === "R" ? "right" : "left";
    const pose = (play: BroadcastPlay, p: number) => {
      const frame = sampleBroadcastPlay(play, p);
      const fielder = frame.players.find((a) => a.defense?.role === "pursuit")!;
      actor.group.position.fromArray(fielder.position);
      actor.group.rotation.y = fielder.heading;
      actor.setAnimation(
        fielder.motion,
        fielder.motionProgress,
        fielder.hands,
        fielder.strideWeight,
        fielder.defense,
      );
      if (p >= 0.67) {
        expect(fielder.hands?.holding).toBe("glove");
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
          play.contact + " " + p,
        ).toBeLessThan(0.008);
      }
      return fielder;
    };
    try {
      const line = event(game, { ...game, pitchKey: 1 }, { kind: "flyout", contact: "line" });
      for (const f of line.before.players) f.handedness = handedness;
      expect(pose(line, 0.657).motion).toBe("dive");
      expect(Math.min(joint("leftFoot").y, joint("rightFoot").y)).toBeGreaterThan(0.1);
      expect(Math.abs(joint("leftFoot").y - joint("rightFoot").y)).toBeGreaterThan(0.09);
      const dive = pose(line, 0.67);
      const pocket = new Vector3(...dive.hands!.glove!);
      expect(pocket.distanceTo(joint("head"))).toBeGreaterThan(0.35);
      const bare = actor.group.worldToLocal(joint(free + "Hand"));
      expect(actor.group.worldToLocal(pocket).z - bare.z).toBeGreaterThan(0.31);
      expect(distanceXZ(dive.position, pose(line, 0.706).position)).toBeGreaterThan(0.1);
      for (let i = 67; i <= 96; i++) pose(line, i / 100);
      const start = event(game, game, { kind: "flyout", contact: "deep" });
      const deep = Array.from({ length: 96 }, (_, pitchKey) => ({
        ...start,
        after: { ...start.after, pitchKey },
      })).find((candidate) => {
        const [f] = assignments(candidate);
        return f.motion === "catch" && f.pocket[2] > f.player.position[2] + 12;
      })!;
      for (const f of deep.before.players) f.handedness = handedness;
      const feet: number[] = [];
      for (let i = 125; i <= 134; i++) {
        const fielder = pose(deep, i / 200);
        expect(fielder.defense?.stride).toBeDefined();
        feet.push(joint("leftFoot").y - joint("rightFoot").y);
      }
      expect(Math.max(...feet) - Math.min(...feet)).toBeGreaterThan(0.16);
      const caught = pose(deep, 0.67);
      const pocketHeight = caught.hands!.glove![1];
      for (let i = 68; i <= 98; i++) pose(deep, i / 100);
      const finish = pose(deep, 0.98);
      expect(Math.cos(finish.heading - headingTo(finish.position, HOME))).toBeGreaterThan(0.996);
      expect(Math.cos(finish.heading - caught.heading)).toBeLessThan(0.25);
      expect(finish.hands!.glove![1]).toBeLessThan(pocketHeight - 0.32);
      expect(pose(deep, 0.67)).toEqual(caught);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
