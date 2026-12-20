import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BOX_DIRT, INFIELD_HEIGHT } from "../model/field";
import { stride } from "../model/pose";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  { action: "run", start: -2, surface: BOX_DIRT },
  { action: "run", start: 9, surface: INFIELD_HEIGHT },
  { action: "walk", start: 54, surface: 0 },
] as const)(
  "plants each skinned cleat through a $action stride on the surface at $surface m",
  async ({ action, start: origin, surface }) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const walk = action === "walk";
    const cycle = walk ? 1.475 : 3.05;
    try {
      for (const handedness of ["L", "R"] as const) {
        const actor = factory.createCharacter({
          id: handedness === "L" ? "short" : "player-42",
          name: "Sam Taylor",
          color: "#244469",
          number: 42,
          role: "runner",
          handedness,
        });
        const shoe = actor.group.getObjectByName("Footwear") as SkinnedMesh;
        const { skinIndex } = shoe.geometry.attributes;
        const v = new Vector3();
        const at = (phase: number) => {
          const distance = phase * cycle;
          actor.group.position.z = origin + distance;
          actor.setAnimation(action, stride([0, 0, 0], [0, 0, distance], walk));
          actor.group.updateMatrixWorld(true);
        };
        for (const side of ["left", "right"]) {
          const offset = (side === "left") === (handedness === "R") ? 0 : 0.5;
          const foot = actor.group.getObjectByName(side + "Foot")!;
          const indices = Array.from({ length: skinIndex.count }, (_, i) => i).filter((i) =>
            shoe.skeleton.bones[skinIndex.getX(i)].name.startsWith(side),
          );
          const ground = () => {
            let min = Infinity;
            for (const i of indices)
              min = Math.min(min, shoe.getVertexPosition(i, v).applyMatrix4(shoe.matrixWorld).y);
            return min - surface;
          };
          const support = walk ? [0.16, 0.22, 0.3, 0.36] : [0.02, 0.06, 0.1, 0.13];
          const bind =
            shoe.skeleton.boneInverses[shoe.skeleton.bones.findIndex((bone) => bone === foot)];
          const studs = indices.filter(
            (i) =>
              v.fromBufferAttribute(shoe.geometry.attributes.position, i).applyMatrix4(bind).y <
              -0.08,
          );
          expect(studs.length).toBeGreaterThan(20);
          let start: Vector3[] | undefined;
          for (const t of support) {
            at(offset + t);
            const sole = studs.map((i) =>
              shoe.getVertexPosition(i, new Vector3()).applyMatrix4(shoe.matrixWorld),
            );
            const reference = (start ??= sole);
            const slip = Math.max(...sole.map((stud, i) => stud.distanceTo(reference[i])));
            expect(slip, side + " planted at " + t).toBeLessThan(0.003);
            expect(Math.abs(ground()), side + " contact at " + t).toBeLessThan(0.003);
          }
          let peak = 0;
          for (let i = 0; i <= 32; i++) {
            at(offset + i / 32);
            const floor = ground();
            expect(floor, side + " sole at " + i / 32).toBeGreaterThan(-0.009);
            if (i / 32 <= (walk ? 0.56 : 0.26))
              expect(floor, side + " support at " + i / 32).toBeLessThan(0.015);
            peak = Math.max(peak, floor);
          }
          expect(peak).toBeGreaterThan(walk ? 0.045 : 0.22);
          expect(peak).toBeLessThan(walk ? 0.13 : 0.48);
        }
      }
    } finally {
      factory.dispose();
    }
  },
);
