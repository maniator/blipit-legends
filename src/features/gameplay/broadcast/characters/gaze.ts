import { Float32BufferAttribute, MathUtils, SkinnedMesh, Vector3 } from "three";

import type { AnimationName } from "./types";

const excursion = 0.22;

/** The two v1 eyes share one skinned mesh and one head bone. Rotate around
 * each globe's own centre, preserving the iris UVs and the socket spacing. */
export function prepareGaze(eyes: SkinnedMesh) {
  const { geometry, skeleton } = eyes;
  const inverse = skeleton.boneInverses[skeleton.bones.findIndex((bone) => bone.name === "head")];
  if (!inverse || geometry.morphAttributes.position) return;
  const { position, normal } = geometry.attributes;
  const vertex = new Vector3();
  const center = new Vector3();
  const up = new Vector3(0, 1, 0);
  const rest = inverse.clone().invert();
  geometry.morphTargetsRelative = true;
  for (const key of ["position", "normal"] as const) {
    const attribute = key === "position" ? position : normal;
    geometry.morphAttributes[key] = [-excursion, excursion].map((angle) => {
      const offset = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
      offset.name = angle < 0 ? "LookRight" : "LookLeft";
      for (let i = 0; i < position.count; i++) {
        vertex.fromBufferAttribute(attribute, i);
        if (key === "position") {
          vertex.applyMatrix4(inverse);
          center.set(Math.sign(vertex.x) * 0.0295, 0.039, 0.086);
          vertex.sub(center).applyAxisAngle(up, angle).add(center).applyMatrix4(rest);
        } else {
          vertex.transformDirection(inverse).applyAxisAngle(up, angle).transformDirection(rest);
        }
        vertex.sub(center.fromBufferAttribute(attribute, i));
        offset.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      return offset;
    });
  }
  eyes.updateMorphTargets();
}

/** Pick up the release around the front shoulder, then shift the eyes
 * across the face as the pitch reaches the plate. Both sides are mirrored. */
export function batterGaze(eyes: SkinnedMesh, leftHanded: boolean) {
  const weights = eyes.morphTargetInfluences;
  const { LookLeft, LookRight } = eyes.morphTargetDictionary ?? {};
  if (!weights || LookLeft === undefined || LookRight === undefined) return;
  const { smoothstep } = MathUtils;
  return (action: AnimationName, p: number) => {
    let angle = 0;
    if (action === "idle" || action === "prepare") angle = 0.19;
    if (["swing", "miss", "bunt", "check", "take"].includes(action)) {
      const wrap = action === "swing" || action === "miss";
      const plate = smoothstep(p, 0.4, 0.54) * (1 - smoothstep(p, 0.58, wrap ? 0.77 : 0.84));
      const ready = wrap ? 1 - smoothstep(p, 0.54, 0.77) + smoothstep(p, 0.77, 1) : 1;
      angle = 0.19 * ready * (1 - plate) - excursion * plate;
    }
    const yaw = ((leftHanded ? -1 : 1) * angle) / excursion;
    weights[LookLeft] = Math.max(0, yaw);
    weights[LookRight] = Math.max(0, -yaw);
  };
}
