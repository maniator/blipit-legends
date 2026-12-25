import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";

import { REST_SKELETON } from "../../motion";
import type { BoneName } from "../../motion/types";
import { movesByItself } from "../finish/moving";
import type { CharacterLibrary } from "../types";

/** Limbs drawn between two joints, with a radius. */
const LIMBS: readonly (readonly [BoneName, BoneName, number, "shirt" | "pants" | "skin"])[] = [
  ["pelvis", "spine_03", 0.15, "shirt"],
  ["spine_03", "neck_01", 0.12, "shirt"],
  ["upperarm_l", "lowerarm_l", 0.05, "shirt"],
  ["lowerarm_l", "hand_l", 0.04, "skin"],
  ["upperarm_r", "lowerarm_r", 0.05, "shirt"],
  ["lowerarm_r", "hand_r", 0.04, "skin"],
  ["thigh_l", "calf_l", 0.08, "pants"],
  ["calf_l", "foot_l", 0.055, "pants"],
  ["thigh_r", "calf_r", 0.08, "pants"],
  ["calf_r", "foot_r", 0.055, "pants"],
  ["foot_l", "ball_l", 0.045, "skin"],
  ["foot_r", "ball_r", 0.045, "skin"],
];

/** Stays sharp while the park streaks behind it, as the real players do. */
const solid = (look: MeshStandardMaterialParameters): MeshStandardMaterial =>
  movesByItself(new MeshStandardMaterial(look));

const UP = new Vector3(0, 1, 0);

/**
 * Plain jointed figures. Used when the real character data cannot be loaded, so the game stays
 * watchable, and by developers to inspect motion without skinning.
 */
export const createSketchLibrary = (): CharacterLibrary => {
  const head = new SphereGeometry(0.115, 16, 12);
  const wood = solid({ color: "#c79a62", roughness: 0.6 });
  const skin = solid({ color: "#b98563", roughness: 0.8 });
  return {
    create: (spec) => {
      const object = new Group();
      const shirt = solid({ color: spec.look?.primary ?? "#20242b" });
      const pants = solid({ color: spec.look?.home ? "#f1f1ee" : "#a9adb3" });
      const materials = { shirt, pants, skin };
      const limbs = LIMBS.map(([from, to, radius, kind]) => {
        const a = new Vector3(...REST_SKELETON.bones[from].position);
        const b = new Vector3(...REST_SKELETON.bones[to].position);
        const mesh = new Mesh(new CapsuleGeometry(radius, a.distanceTo(b), 4, 10), materials[kind]);
        mesh.castShadow = true;
        object.add(mesh);
        return { from, to, mesh };
      });
      const skull = new Mesh(head, shirt);
      skull.castShadow = true;
      const bat = new Mesh(new CapsuleGeometry(0.03, 0.82, 4, 8), wood);
      object.add(skull, bat);
      const at = Object.fromEntries(
        Object.keys(REST_SKELETON.bones).map((name) => [name, new Vector3()]),
      ) as Record<BoneName, Vector3>;
      const q = new Quaternion();
      const d = new Vector3();
      return {
        object,
        scale: 1,
        applyPose: ({ pelvisPosition, rotations }) => {
          for (const name of Object.keys(at) as BoneName[]) {
            const { parent, position } = REST_SKELETON.bones[name];
            if (!parent) {
              at[name].set(...(pelvisPosition as [number, number, number]));
              continue;
            }
            const rest = REST_SKELETON.bones[parent].position;
            const r = rotations[parent];
            d.set(position[0] - rest[0], position[1] - rest[1], position[2] - rest[2]);
            at[name].copy(d.applyQuaternion(q.set(r[0], r[1], r[2], r[3]))).add(at[parent]);
          }
          for (const { from, to, mesh } of limbs) {
            mesh.position.lerpVectors(at[from], at[to], 0.5);
            mesh.quaternion.setFromUnitVectors(UP, d.subVectors(at[to], at[from]).normalize());
          }
          skull.position.copy(at.head).y += 0.09;
        },
        setBat: (direction, held = spec.throws === "R" ? "l" : "r") => {
          bat.visible = direction !== null;
          if (!direction) return;
          d.set(direction[0], direction[1], direction[2]).normalize();
          bat.quaternion.setFromUnitVectors(UP, d);
          bat.position.copy(at[`hand_${held}`]).addScaledVector(d, 0.4);
        },
        setDistance: () => {},
        dispose: () => {
          limbs.forEach(({ mesh }) => mesh.geometry.dispose());
          bat.geometry.dispose();
          shirt.dispose();
          pants.dispose();
        },
      };
    },
    // They have no faces to fetch.
    welcome: async () => {},
    dispose: () => {
      head.dispose();
      wood.dispose();
      skin.dispose();
    },
  };
};
