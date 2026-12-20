import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GATHER_SHARE, PITCH_CONTACT } from "../model/actionClock";
import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  [11, "groundout", 1, "R"],
  [193, "fielder-choice", 2, "R"],
  [193, "fielder-choice", 2, "L"],
] as const)(
  "charges bunt %i (%s), lifts from the turf and steps towards %i (%s)",
  async (pitchKey, kind, forceBase, handedness) => {
    const play = event(
      game,
      { ...game, pitchKey },
      { kind, forceBase, contact: "ground", bunt: true },
    );
    play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
    const [{ player, catchAt, releaseAt }] = assignments(play);
    expect(player.role).toBe("pitcher");
    Object.assign(player, { id: "p_fix_home_p1", handedness, number: 3 });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter(player);
      const group = actor.group;
      const joint = (name: string) => group.getObjectByName(name)!.getWorldPosition(new Vector3());
      const lead = handedness === "R" ? "left" : "right";
      const trail = handedness === "R" ? "right" : "left";
      const mitt = group.getObjectByName("fieldingGlove")!;
      const sample = (p: number) => {
        const frame = sampleBroadcastPlay(play, p);
        const f = frame.players.find((a) => a.id === player.id)!;
        group.position.fromArray(f.position);
        group.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        group.updateMatrixWorld(true);
        if (p < catchAt - 0.02) return f;
        if (p < catchAt) {
          expect(frame.ball[1]).toBeCloseTo(0.045, 6);
          expect(f.hands?.holding).toBeUndefined();
        } else {
          expect(f.hands?.holding).toBe("throwing");
          expect(
            new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
          ).toBeLessThan(0.008);
        }
        return f;
      };
      // Neither supporting cleat can slide from the delivery landing
      // to an infielder's default stance while the pitcher reads the bunt.
      sample(PITCH_CONTACT);
      const left = joint("leftFoot"),
        right = joint("rightFoot");
      sample(PITCH_CONTACT + 0.016);
      expect(joint("leftFoot").distanceTo(left)).toBeLessThan(0.01);
      expect(joint("rightFoot").distanceTo(right)).toBeLessThan(0.01);
      expect(sample(catchAt - 0.012).defense?.steps?.infield).toBe(true);
      sample(catchAt - 0.002);
      const toe = joint(lead + "Foot");
      const take = sample(catchAt);
      expect(toe.distanceTo(joint(lead + "Foot"))).toBeLessThan(0.01);
      expect(take.hands?.flipOpen).toBe(1);
      const palm = group.getObjectByName("throwingPalm")!;
      expect(new Vector3(0, 0, 1).transformDirection(palm.matrixWorld).y).toBeLessThan(-0.9);
      const elbow = joint(trail + "Forearm");
      expect(elbow.distanceTo(joint(trail + "Shin"))).toBeGreaterThan(0.14);
      const fingers = new Vector3(0, 1, 0).transformDirection(mitt.matrixWorld);
      const arm = joint(lead + "Hand").sub(joint(lead + "Forearm"));
      expect(fingers.angleTo(arm)).toBeLessThan(Math.PI / 3);
      const duration = releaseAt! - catchAt;
      const exchange = catchAt + GATHER_SHARE * duration;
      const plant = joint(lead + "Foot");
      for (let i = 1; i <= 8; i++) {
        sample(catchAt + (duration * GATHER_SHARE * i) / 8);
        expect(joint(lead + "Foot").distanceTo(plant)).toBeLessThan(0.01);
      }
      const knee = joint(trail + "Shin");
      const anchor = joint(trail + "Foot");
      sample(exchange + 1e-8);
      expect(joint(trail + "Shin").distanceTo(knee)).toBeLessThan(0.004);
      sample(catchAt + 0.69 * duration);
      expect(joint(trail + "Foot").distanceTo(anchor)).toBeLessThan(0.01);
      const thrown = sample(releaseAt!);
      expect(Math.acos(Math.cos(thrown.heading - take.heading))).toBeLessThan(2.4);
      sample(catchAt);
      expect(joint(trail + "Forearm")).toEqual(elbow);
      actor.dispose();
    } finally {
      factory.dispose();
    }
  },
);
