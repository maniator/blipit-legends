import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  type BroadcastPlay,
  createBroadcastSnapshot,
  PITCH_CONTACT,
  sampleBroadcastPlay,
} from "../model";
import { distanceXZ, MOUND } from "../model/field";
import { travel } from "../model/sideline";
import type { AnimatedPlayer, Vec3 } from "../model/types";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

async function fixture(handedness: "L" | "R") {
  const before = createBroadcastSnapshot(
    createFreshGameState(["ct_fixture_away_00", "ct_fixture_home_00"]),
  );
  const player = before.players.find((p) => p.role === "pitcher")!;
  player.id = "p_fix_away_p1";
  player.number = 48;
  player.handedness = handedness;
  const play: BroadcastPlay = {
    before,
    after: { ...before, pitchKey: 24 },
    kind: "groundout",
    contact: "ground",
    pitchType: "fastball",
    forceBase: 1,
    swung: true,
    intentionalWalk: false,
    walkOff: false,
    halfChanged: true,
    eventKey: "test",
  };
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  const actor = factory.createCharacter({ ...player, role: "pitcher" });
  const shoe = actor.group.getObjectByName("Footwear") as SkinnedMesh;
  const { skinIndex } = shoe.geometry.attributes;
  const vertex = new Vector3();
  function measure(p: AnimatedPlayer) {
    actor.group.position.fromArray(p.position);
    actor.group.rotation.y = p.heading;
    actor.setAnimation(p.motion, p.motionProgress, p.hands, p.strideWeight, p.defense);
    actor.group.updateMatrixWorld(true);
    const gap = [Infinity, Infinity];
    for (let i = 0; i < skinIndex.count; i++) {
      shoe.getVertexPosition(i, vertex).applyMatrix4(shoe.matrixWorld);
      const side = shoe.skeleton.bones[skinIndex.getX(i)].name.startsWith("left") ? 0 : 1;
      const radius = Math.hypot(vertex.x, vertex.z - MOUND[2]);
      const angle = (Math.PI * Math.max(0, Math.min(1, (radius - 0.8) / 1.95))) / 2;
      const surface = Math.max(0.027, 0.025 + 0.225 * Math.cos(angle));
      gap[side] = Math.min(gap[side], vertex.y - surface);
    }
    return gap;
  }
  return { player, play, measure, dispose: () => factory.dispose() };
}

it.each(["R", "L"] as const)(
  "keeps both cleats clear as a %s-handed pitcher leaves the mound on a curved pursuit",
  async (side) => {
    const { play, measure, dispose } = await fixture(side);
    try {
      // The two groundouts break to opposite sides of the rubber.
      if (side === "L") play.after.pitchKey = 155;
      const sample = (p: number) =>
        sampleBroadcastPlay(play, p).players.find((player) => player.role === "pitcher")!;
      const landing = measure(sample(PITCH_CONTACT));
      const plants = [0, 0];
      let distance = 0;
      for (let i = 0; i <= 90; i++) {
        const player = sample(PITCH_CONTACT + i / 500);
        distance = distanceXZ(player.position, MOUND);
        if (distance > 5.5) break;
        const gaps = measure(player);
        for (const [foot, gap] of gaps.entries()) {
          expect(gap, "step " + i + " foot " + foot).toBeGreaterThan(-0.008);
          if (i > 18 && gap < 0.008) plants[foot]++;
        }
        if (i < 10) expect(Math.min(...gaps)).toBeLessThan(0.008);
      }
      expect(distance).toBeGreaterThan(5.5);
      expect(Math.sign(sample(0.46).position[0])).toBe(side === "R" ? 1 : -1);
      expect(Math.min(...plants)).toBeGreaterThan(2);
      expect(measure(sample(PITCH_CONTACT))).toEqual(landing);
    } finally {
      dispose();
    }
  },
);

it("keeps the pitcher supported when walking onto and off the slope", async () => {
  const { player, measure, dispose } = await fixture("L");
  try {
    const grass: Vec3 = [-3.4, 0, MOUND[2]];
    for (const [from, to] of [
      [grass, MOUND],
      [MOUND, grass],
    ]) {
      for (let i = 0; i <= 60; i++) {
        const gaps = measure(travel(player, from, to, i / 60, "walk", 0.25));
        expect(Math.abs(Math.min(...gaps)), "step " + i).toBeLessThan(0.008);
      }
    }
  } finally {
    dispose();
  }
});
