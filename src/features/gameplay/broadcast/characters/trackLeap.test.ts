import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "loads one leg and lands at the fence without taking possession (%s)",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      role: "fielder",
      id: "wall",
      name: "Holt",
      handedness,
      color: "#490b2e",
      number: 7,
    });
    const base = event(game, game, { kind: "home-run", contact: "deep" });
    const play = Array.from({ length: 100 }, (_, pitchKey) => ({
      ...base,
      after: { ...base.after, pitchKey },
    })).find((candidate) =>
      sampleBroadcastPlay(candidate, 0.67).players.some((a) => a.defense?.wall),
    )!;
    for (const player of play.before.players) player.handedness = handedness;
    const joint = (name: string) =>
      actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    const pose = (p: number) => {
      const frame = sampleBroadcastPlay(play, p);
      const fielder = frame.players.find((a) => a.defense?.wall)!;
      actor.group.position.fromArray(fielder.position);
      actor.group.rotation.y = fielder.heading;
      actor.setAnimation(
        fielder.motion,
        fielder.motionProgress,
        fielder.hands,
        fielder.strideWeight,
        fielder.defense,
      );
      expect(actor.ballPosition!()).toBeUndefined();
      return joint("hips").y;
    };
    try {
      const load = pose(0.6462);
      const peak = pose(0.67);
      expect(peak - load).toBeGreaterThan(0.65);
      expect(Math.abs(joint("leftShin").y - joint("rightShin").y)).toBeGreaterThan(0.17);
      expect(Math.min(joint("leftFoot").y, joint("rightFoot").y)).toBeGreaterThan(0.6);
      const glove = actor.group
        .getObjectByName("fieldingGlove")!
        .localToWorld(new Vector3(0, 0.105, 0.083));
      expect(glove.y).toBeGreaterThan(2.49);
      expect(peak - pose(0.6812)).toBeGreaterThan(0.7);
      expect(Math.min(joint("leftFoot").y, joint("rightFoot").y)).toBeLessThan(0.16);
      expect(pose(0.67)).toBeCloseTo(peak);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
