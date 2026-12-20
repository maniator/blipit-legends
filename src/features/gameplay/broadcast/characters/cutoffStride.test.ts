import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// On 212 the second baseman dragged the planted left foot nearly a
// metre while raising the signal. Also exercise the opposite cutoff.
it.each([
  [212, "triple", "deep", "2B", "p_fix_away_3", 27, "R"],
  [108, "double", "line", "SS", "p_fix_home_5", 15, "L"],
] as const)(
  "steps into the cutoff signal and holds the receiving stance on %i",
  async (pitchKey, kind, contact, slot, id, number, handedness) => {
    const play = event(game, { ...game, pitchKey }, { kind, contact });
    play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
    const [, cutoff] = assignments(play);
    expect(cutoff.player.slot).toBe(slot);
    Object.assign(cutoff.player, { id, number, handedness });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter(cutoff.player);
      const g = actor.group;
      const shoe = g.getObjectByName("Footwear") as SkinnedMesh;
      const { position, skinIndex } = shoe.geometry.attributes;
      const feet = ["leftFoot", "rightFoot"].map((name) => {
        const foot = g.getObjectByName(name)!;
        const index = shoe.skeleton.bones.findIndex((bone) => bone === foot);
        const vertices = Array.from({ length: position.count }, (_, i) => i).filter(
          (i) => skinIndex.getX(i) === index,
        );
        return { foot, vertices, anchor: undefined as Vector3 | undefined, plants: 0 };
      });
      const point = new Vector3();
      const sample = (p: number) => {
        const frame = sampleBroadcastPlay(play, p);
        const f = frame.players.find((player) => player.id === id)!;
        g.position.fromArray(f.position);
        g.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        g.updateMatrixWorld(true);
        for (const step of feet) {
          // Count a patch of tread, so a glancing toe cannot start a plant.
          let down = 0;
          for (const i of step.vertices) {
            if (shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld).y < 0.003) down++;
            if (down >= 8) break;
          }
          if (down < 8) {
            step.anchor = undefined;
            continue;
          }
          const here = step.foot.getWorldPosition(point);
          if (!step.anchor) {
            step.plants++;
            step.anchor = here.clone();
          }
          expect(here.distanceTo(step.anchor)).toBeLessThan(0.02);
        }
        return frame;
      };
      const stop = broadcastElapsedAtProgress(pace, play, cutoff.cutoffAt!);
      for (let ms = stop - 1600; ms < stop; ms += 20)
        sample(broadcastProgressAtElapsed(pace, play, ms));
      sample(cutoff.cutoffAt!);
      const hand = g.getObjectByName(handedness === "R" ? "rightHand" : "leftHand")!;
      const signal = hand.getWorldPosition(new Vector3());
      expect(signal.y).toBeGreaterThan(g.getObjectByName("head")!.getWorldPosition(point).y);
      for (const step of feet) {
        expect(step.plants).toBeGreaterThan(1);
        expect(step.anchor).toBeDefined();
      }
      const take = sample(cutoff.catchAt);
      expect(
        point.fromArray(actor.ballPosition!()!).distanceTo(new Vector3(...take.ball)),
      ).toBeLessThan(0.008);
      sample(cutoff.cutoffAt!);
      expect(hand.getWorldPosition(point).distanceTo(signal)).toBeLessThan(1e-6);
      actor.dispose();
    } finally {
      factory.dispose();
    }
  },
);
