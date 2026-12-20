import { type Mesh, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PITCH_CONTACT } from "../model/actionClock";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as speed } from "../pacingConstants";
import { BAT_LENGTH } from "./bat";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// Probe the actual mesh in bat coordinates. The narrow handle and raised
// knob can cross a sleeve even with the wrist joint well clear of the shaft.
function clearance({ x, y, z }: Vector3) {
  if (y < 0 || y > BAT_LENGTH) return Infinity;
  const radius =
    y <= 0.011 ? 0.027 : y <= 0.025 ? 0.019 : y < 0.19 ? 0.015 : y < 0.48 ? 0.024 : 0.033;
  return Math.hypot(x, z) - radius;
}

it.each([
  ["walk", 20, "p_fix_home_4", "R", 2, [289, 312, 328, 361, 372, 411]],
  ["walk", 20, "p_fix_home_4", "L", 2, [289, 312, 328, 361, 372, 411]],
  ["groundout", 11, "p_fix_home_1", "R", 0, [317, 324, 327, 330]],
  ["flyout", 125, "p_fix_home_8", "L", 1, [520, 540, 560, 575, 610]],
  ["flyout", 43, "p_fix_away_1", "R", 0, [500, 515, 522, 530, 560]],
] as const)(
  "clears the helmet and both arms through %s on %i (%s, %s)",
  async (kind, pitchKey, id, handedness, strikes, times) => {
    const play = event(
      game,
      { ...game, pitchKey },
      kind === "walk"
        ? { kind, pitchType: "fastball", intentional: false }
        : {
            kind,
            pitchType: "fastball",
            contact: kind === "flyout" ? "line" : "ground",
            forceBase: kind === "groundout" ? 1 : undefined,
          },
    );
    play.before.teams =
      kind === "flyout" ? ["LAK", "RIV"] : ["ct_fixture_away_00", "ct_fixture_home_00"];
    play.before.strikes = strikes;
    const b = play.before.players.find((p) => p.role === "batter")!;
    Object.assign(b, { id, handedness });
    b.position[0] = Math.abs(b.position[0]) * (handedness === "R" ? 1 : -1);
    b.heading = ((handedness === "R" ? -1 : 1) * Math.PI) / 2;
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter(b);
      const g = actor.group;
      const bone = (name: string) => g.getObjectByName(name)!;
      const bat = bone("baseballBat");
      const skin = bone("Skin") as SkinnedMesh;
      const helmet = bone("battingHelmet") as Mesh;
      const vertices = helmet.geometry.attributes.position;
      const joints = skin.geometry.attributes.skinIndex;
      const arms = Array.from({ length: joints.count }, (_, i) => i).filter((i) =>
        /UpperArm|Forearm/.test(skin.skeleton.bones[joints.getX(i)].name),
      );
      const contact = broadcastElapsedAtProgress(speed, play, PITCH_CONTACT);
      const point = new Vector3();
      const joint = (name: string) => bone(name).getWorldPosition(new Vector3());
      for (const ms of times) {
        const frame = sampleBroadcastPlay(
          play,
          broadcastProgressAtElapsed(speed, play, contact + ms),
        );
        const hitter = frame.players.find((p) => p.id === id)!;
        g.position.fromArray(hitter.position);
        g.rotation.y = hitter.heading;
        actor.setAnimation(hitter.motion, hitter.motionProgress, hitter.hands, hitter.strideWeight);
        g.updateMatrixWorld(true);
        expect(bat.visible).toBe(true);
        expect(hitter.hands?.boxExit).toBeDefined();
        const toBat = bat.matrixWorld.clone().invert().multiply(skin.matrixWorld);
        let gap = Infinity;
        for (const i of arms)
          gap = Math.min(gap, clearance(skin.getVertexPosition(i, point).applyMatrix4(toBat)));
        expect(gap, "arm at " + ms).toBeGreaterThan(0);
        if (hitter.hands!.boxExit!.airborne > 0.1) {
          // Run mixing used to turn the open hand back through the forearm.
          for (const side of ["left", "right"]) {
            const wrist = joint(side + "Hand");
            const forearm = wrist.clone().sub(joint(side + "Forearm"));
            expect(forearm.angleTo(joint(side + "Finger3_1").sub(wrist))).toBeLessThan(1);
          }
        }
        if (kind === "walk") {
          const lead = handedness === "R" ? "left" : "right";
          const wrist = joint(lead + "Hand");
          const arm = wrist.clone().sub(joint(lead + "Forearm"));
          expect(arm.angleTo(joint(lead + "Finger3_1").sub(wrist))).toBeLessThan(1.55);
          toBat.copy(bat.matrixWorld).invert().multiply(helmet.matrixWorld);
          let brim = Infinity;
          for (let i = 0; i < vertices.count; i++)
            brim = Math.min(
              brim,
              clearance(point.fromBufferAttribute(vertices, i).applyMatrix4(toBat)),
            );
          expect(brim, "helmet at " + ms).toBeGreaterThan(0);
        }
      }
      actor.dispose();
    } finally {
      factory.dispose();
    }
  },
);
