import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { distanceXZ } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "slides under a low liner and protects the ball with the %s thrower's glove",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const base = event(game, game, { kind: "flyout", contact: "line" });
    const play = Array.from({ length: 120 }, (_, pitchKey) => ({
      ...base,
      after: { ...base.after, pitchKey },
    })).find((item) => assignments(item)[0].motion === "slide")!;
    const { player, catchAt } = assignments(play)[0];
    player.handedness = handedness;
    const actor = factory.createCharacter({
      role: "fielder",
      id: player.id,
      name: "Fielder",
      number: 8,
      color: "#114477",
      handedness,
    });
    const joint = (name: string) =>
      actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    const sample = (p: number) => {
      const frame = sampleBroadcastPlay(play, p);
      const fielder = frame.players.find((a) => a.id === player.id)!;
      actor.group.position.fromArray(fielder.position);
      actor.group.rotation.y = fielder.heading;
      actor.setAnimation(
        fielder.motion,
        fielder.motionProgress,
        fielder.hands,
        fielder.strideWeight,
        fielder.defense,
      );
      if (p >= catchAt) {
        expect(fielder.hands?.holding).toBe("glove");
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
          "held " + p,
        ).toBeLessThan(0.008);
      } else expect(fielder.hands?.holding).toBeUndefined();
      return fielder;
    };
    try {
      const approach = sample(0.61);
      expect(joint("hips").y).toBeGreaterThan(0.61);
      const catchFrame = sample(catchAt);
      expect(catchFrame.motion).toBe("slide");
      expect(distanceXZ(approach.position, catchFrame.position)).toBeGreaterThan(1.1);
      expect(joint("hips").y).toBeLessThan(0.24);
      const lead = handedness === "R" ? "left" : "right";
      const trail = handedness === "R" ? "right" : "left";
      expect(joint(lead + "Foot").distanceTo(joint("hips"))).toBeGreaterThan(0.7);
      expect(joint(trail + "Foot").distanceTo(joint("hips"))).toBeLessThan(0.65);
      const slide = sample(0.71);
      expect(distanceXZ(slide.position, catchFrame.position)).toBeGreaterThan(0.25);
      for (let i = 72; i <= 97; i++) sample(i / 100);
      expect(joint("hips").y).toBeGreaterThan(0.76);
      expect(sample(catchAt).hands?.glove).toEqual(catchFrame.hands?.glove);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
