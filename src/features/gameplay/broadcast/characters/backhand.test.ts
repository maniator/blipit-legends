import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  [77, "groundout", "R", "p_fix_away_3", true],
  [128, "double-play", "R", "p_fix_away_3", true],
  [38, "fielder-choice", "L", "p_fix_home_4", true],
  [157, "groundout", "R", "p_fix_home_5", false],
] as const)(
  "fields the lateral grounder on pitch %i and transfers to the throwing hand",
  async (pitchKey, kind, handedness, id, across) => {
    const play = event(
      game,
      { ...game, pitchKey },
      { kind, contact: "ground", forceBase: kind === "groundout" ? 1 : 2 },
    );
    play.before.teams = id.startsWith("p_fix_away")
      ? ["ct_fixture_away_00", "ct_fixture_home_00"]
      : ["LAK", "RIV"];
    Object.assign(assignments(play)[0].player, { id, handedness });
    const [{ player, catchAt, releaseAt, pocket }] = assignments(play);
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter({ ...player, color: "#114477" });
      const group = actor.group;
      const mitt = group.getObjectByName("fieldingGlove")!;
      const joint = (name: string) =>
        group.worldToLocal(group.getObjectByName(name)!.getWorldPosition(new Vector3()));
      const sign = handedness === "R" ? 1 : -1;
      const glove = sign === 1 ? "left" : "right",
        bare = sign === 1 ? "right" : "left";
      const sample = (p: number) => {
        const frame = sampleBroadcastPlay(play, p);
        const f = frame.players.find((a) => a.id === id)!;
        group.position.fromArray(f.position);
        group.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        group.updateMatrixWorld(true);
        if (p >= catchAt)
          expect(
            new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
          ).toBeLessThan(0.008);
        return f.hands?.holding;
      };
      expect(sample(catchAt - 0.001)).toBeUndefined();
      expect(sample(catchAt)).toBe("glove");
      const ball = group.worldToLocal(new Vector3(...pocket));
      const knee = joint(bare + "Shin");
      const forearm = joint(glove + "Forearm");
      const facing = new Vector3(0, 0, 1).transformDirection(mitt.matrixWorld);
      const incoming = new Vector3(-pocket[0], 0, -pocket[2]).normalize();
      expect(facing.dot(incoming)).toBeGreaterThan(0.9);
      if (across) {
        // The turned chest carries the arm across the body without
        // burying the web in the bent knee or reaching through the leg.
        expect(sign * (knee.x - ball.x)).toBeGreaterThan(0.12);
        expect(sign * joint(glove + "UpperArm").x).toBeLessThan(-0.1);
        expect(forearm.z - knee.z).toBeGreaterThan(0.1);
        expect(sign * (knee.x - joint(bare + "Hand").x)).toBeGreaterThan(0.15);
      } else {
        expect(sign * ball.x).toBeGreaterThan(0);
        expect(sign * joint(glove + "UpperArm").x).toBeGreaterThan(0);
      }
      for (let i = 1; i < 36; i++) sample(catchAt + ((releaseAt! - catchAt) * i) / 36);
      expect(sample(releaseAt!)).toBe("throwing");
      expect(sample(catchAt)).toBe("glove");
      expect(joint(bare + "Shin")).toEqual(knee);
      actor.dispose();
    } finally {
      factory.dispose();
    }
  },
);
