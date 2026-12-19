import { type Mesh, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { HandTargets } from "../model/types";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// The front and back panels share a UV patch on the game jersey.
function torsoSurface(jersey: SkinnedMesh) {
  const uv = jersey.geometry.attributes.uv;
  const vertices = Array.from({ length: uv.count }, (_, i) => i).filter(
    (i) => uv.getX(i) * 512 < 369 && uv.getY(i) * 512 < 170,
  );
  expect(vertices.length).toBeGreaterThan(0);
  return () => {
    const surface = vertices.map((i) =>
      jersey.getVertexPosition(i, new Vector3()).applyMatrix4(jersey.matrixWorld),
    );
    return (joint: Vector3) => Math.min(...surface.map((point) => point.distanceTo(joint)));
  };
}

it.each(["R", "L"] as const)(
  "clears the %s hitter's visor and keeps both hands wrapped through the cut",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const sign = handedness === "R" ? 1 : -1;
    try {
      // A low outside drive, a high swinging strike and a jammed foul from
      // live pitch lanes. Use the real builds and mirror each across the plate.
      for (const [id, inside, height, approach, barrel] of [
        ["p_fix_away_7", -0.0705, 0.8411, "drive", "glance"],
        ["p_fix_away_7", -0.1389, 1.1659, "drive", "ground"],
        ["p_fix_away_3", 0.0429, 1.1757, "contact", undefined],
        ["p_fix_away_3", -0.1344, 0.8522, "protect", undefined],
        ["p_fix_home_2", -0.1186, 0.7871, "drive", "deep"],
        ["p_fix_home_5", -0.1496, 1.1595, "contact", undefined],
        ["p_fix_home_4", 0.1487, 0.9846, "contact", "glance"],
        ["p_fix_home_1", -0.1101, 1.1388, "drive", "ground"],
        ["p_fix_home_4", -0.0705, 0.9528, "contact", undefined],
        ["p_fix_home_4", 0.1227, 1.1767, "protect", undefined],
        ["p_fix_home_4", 0.01, 0.9848, "drive", "deep"],
        ["p_fix_away_7", 0.1427, 0.8404, "contact", undefined],
        ["p_fix_away_9", 0.1474, 0.8821, "protect", "glance"],
      ] as const) {
        const actor = factory.createCharacter({
          id,
          role: "batter",
          name: "Sam Taylor",
          number: 42,
          color: "#244469",
          handedness,
        });
        actor.group.position.set(sign * 0.87, 0, -0.03);
        actor.group.rotation.y = (-sign * Math.PI) / 2;
        const bone = (name: string) => actor.group.getObjectByName(name)!;
        const point = (name: string) => bone(name).getWorldPosition(new Vector3());
        const bat = bone("baseballBat");
        const surface = torsoSurface(bone("Uniform") as SkinnedMesh);
        const helmet = bone("battingHelmet") as Mesh;
        const vertices = helmet.geometry.attributes.position;
        const skin = bone("Skin") as SkinnedMesh;
        const joints = skin.geometry.attributes.skinIndex;
        const head = skin.skeleton.bones.findIndex((joint) => joint.name === "head");
        expect(head).toBeGreaterThanOrEqual(0);
        const hitting: HandTargets["hitting"] = {
          location: [sign * inside, height, 0.22 + 0.51 * inside],
          approach,
        };
        try {
          for (const phase of [
            0.43, 0.44, 0.45, 0.46, 0.47, 0.48, 0.49, 0.505, 0.515, 0.525, 0.54, 0.58, 0.6, 0.62,
            0.66, 0.81,
          ]) {
            const release = phase === 0.81 && barrel === "ground";
            const boxExit: HandTargets["boxExit"] = release
              ? {
                  step: -0.09,
                  airborne: -0.015,
                  origin: [sign * 0.87, 0, -0.03],
                  heading: actor.group.rotation.y,
                  finish: "swing",
                }
              : undefined;
            actor.setAnimation(barrel ? "swing" : "miss", phase, { hitting, barrel, boxExit });
            actor.group.updateMatrixWorld(true);
            const label = id + " at " + phase;
            // Check actual helmet vertices against the 27 mm knob and
            // narrow handle. A head-center proxy misses the visor.
            const toBat = bat.matrixWorld.clone().invert().multiply(helmet.matrixWorld);
            const vertex = new Vector3();
            let clearance = Infinity;
            for (let i = 0; i < vertices.count; i++) {
              vertex.fromBufferAttribute(vertices, i).applyMatrix4(toBat);
              vertex.y = Math.min(0, vertex.y);
              clearance = Math.min(clearance, vertex.length());
            }
            expect(clearance, label + " visor").toBeGreaterThan(0.03);
            if ((height > 1.1 || !barrel) && phase >= 0.49 && phase <= 0.54) {
              toBat.copy(bat.matrixWorld).invert().multiply(skin.matrixWorld);
              let chin = Infinity;
              for (let i = 0; i < joints.count; i++) {
                if (joints.getX(i) !== head) continue;
                skin.getVertexPosition(i, vertex).applyMatrix4(toBat);
                vertex.y = Math.min(0, vertex.y);
                chin = Math.min(chin, vertex.length());
              }
              expect(chin, label + " chin").toBeGreaterThan(0.03);
            }
            const gap = phase >= 0.48 && phase <= 0.54 ? surface() : undefined;
            for (const side of ["left", "right"]) {
              const wrist = point(side + "Hand");
              const elbow = point(side + "Forearm");
              if (gap) {
                expect(gap(elbow), label + " " + side + " elbow").toBeGreaterThan(0.046);
                expect(gap(elbow.clone().lerp(wrist, 0.45)), label + " forearm").toBeGreaterThan(
                  0.046,
                );
                expect(gap(wrist), label + " wrist").toBeGreaterThan(0.03);
              }
              const knuckle = point(side + "Finger3_1");
              const bend = wrist.clone().sub(elbow).angleTo(knuckle.clone().sub(wrist));
              expect(bend, label + " " + side + " wrist").toBeLessThan(1.8);
              bat.worldToLocal(knuckle);
              expect(Math.hypot(knuckle.x, knuckle.z), label + " grip").toBeLessThan(0.07);
              expect(knuckle.y, label + " knob").toBeGreaterThan(0.018);
              expect(knuckle.y, label + " handle").toBeLessThan(0.18);
            }
          }
        } finally {
          actor.dispose();
        }
      }
    } finally {
      factory.dispose();
    }
  },
);
