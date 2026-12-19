import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { BAG_SIZE, BAG_TOP, BASES, INFIELD_HEIGHT } from "../model/field";
import { fieldPlayer } from "../model/fielding";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "clears the bag through a %s thrower's last stride, force and relay",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      // Reproduce both feeds to first, including the relay where the
      // arriving shoe crosses the pad, then check the opposite corner.
      for (const [key, outcome] of [
        [11, { kind: "groundout", contact: "ground", forceBase: 1 }],
        [104, { kind: "double-play", contact: "ground", forceBase: 2 }],
        [13, { kind: "fielder-choice", contact: "ground", forceBase: 3 }],
      ] as const) {
        const play = event(game, { ...game, pitchKey: key }, outcome);
        play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
        for (const a of assignments(play).filter((f) => f.base)) {
          const base = a.base!;
          a.player.handedness = handedness;
          const actor = factory.createCharacter({
            ...a.player,
            id: base === 1 ? "p_fix_away_2" : "p_fix_away_5",
            color: "#723546",
          });
          const g = actor.group;
          const shoes = g.getObjectByName("Footwear") as SkinnedMesh;
          const point = new Vector3(),
            bag = new Vector3(...BASES[base]);
          const joint = (name: string) => g.getObjectByName(name)!.getWorldPosition(new Vector3());
          const lead = handedness === "R" ? "left" : "right";
          const trail = handedness === "R" ? "right" : "left";
          const anchor = base === 1 ? trail : lead;
          const one = (offset: number) => {
            const f = fieldPlayer(a, a.catchAt + offset, play);
            g.position.fromArray(f.position);
            g.rotation.y = f.heading;
            actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
            g.updateMatrixWorld(true);
            let low = Infinity,
              support = Infinity;
            for (let i = 0; i < shoes.geometry.attributes.position.count; i++) {
              shoes.getVertexPosition(i, point).applyMatrix4(shoes.matrixWorld).sub(bag);
              support = Math.min(support, point.y);
              if (Math.abs(point.x) + Math.abs(point.z) <= BAG_SIZE / Math.SQRT2)
                low = Math.min(low, point.y);
            }
            return { low, support, foot: joint(anchor + "Foot"), hips: joint("hips"), f };
          };
          const receipt = one(0);
          const label = key + " at " + base;
          expect(Math.abs(receipt.low - BAG_TOP), label).toBeLessThan(0.008);
          expect(receipt.f.hands?.holding).toBe("glove");
          expect(
            new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...a.pocket)),
          ).toBeLessThan(0.008);
          let gap = Infinity,
            floor = 0;
          for (let i = -60; i <= Math.min(86, Math.floor((1 - a.catchAt) * 500)); i++) {
            const shot = one(i / 500);
            gap = Math.min(gap, shot.low - BAG_TOP);
            if (a.releaseAt && i >= 0 && i <= 51)
              floor = Math.max(floor, shot.support - INFIELD_HEIGHT);
          }
          expect(gap, label).toBeGreaterThan(-0.007);
          expect(one(-0.004).foot.distanceTo(receipt.foot), label).toBeLessThan(0.01);
          if (a.releaseAt) {
            expect(receipt.hips.y).toBeLessThan(0.91);
            expect(floor, label).toBeLessThan(0.025);
            const plant = one(0.052);
            expect(plant.foot.distanceTo(receipt.foot)).toBeGreaterThan(0.28);
            expect(plant.foot.distanceTo(one(0.06).foot)).toBeLessThan(0.01);
          }
          expect(one(0).foot.distanceTo(receipt.foot)).toBeLessThan(1e-6);
          actor.dispose();
        }
      }
    } finally {
      factory.dispose();
    }
  },
);
