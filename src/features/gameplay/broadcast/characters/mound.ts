import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

import { MOUND, MOUND_RADIUS, moundHeight } from "../model/field";
import { soleProfile } from "./gait";
import { solveLimb } from "./grip";

const edges = [-1, 1];

/** The trailing leg can still be on clay as the lead cleat lands on
 * grass. Preserve the gait's lift and toe roll, solving each leg against
 * its own footprint after the delivery and running poses are blended. */
export function moundFooting(group: Object3D, model: Object3D, bones: ReadonlyMap<string, Bone>) {
  const legs = ["left", "right"].map((side) => ({
    thigh: bones.get(side + "Thigh")!,
    shin: bones.get(side + "Shin")!,
    foot: bones.get(side + "Foot")!,
    ankle: new Vector3(),
    knee: new Vector3(),
    rotation: new Quaternion(),
  }));
  const point = new Vector3();
  const origin = new Vector3();
  return (delivery = 0) => {
    const { x, y, z } = group.position;
    if (Math.hypot(x - MOUND[0], z - MOUND[2]) > MOUND_RADIUS + 1) return;
    let drop = 0;
    for (const { thigh, shin, foot, ankle, knee, rotation } of legs) {
      foot.getWorldPosition(ankle);
      shin.getWorldPosition(knee);
      rotation.copy(thigh.quaternion).multiply(shin.quaternion).multiply(foot.quaternion);
      let flat = Infinity;
      let gap = Infinity;
      for (const [depth, forward, width] of soleProfile) {
        for (const edge of edges) {
          point.set(edge * width, -depth, forward).applyMatrix4(foot.matrixWorld);
          flat = Math.min(flat, point.y - y);
          gap = Math.min(gap, point.y - moundHeight(point.x, point.z));
        }
      }
      const shift = Math.max(0, flat) * (1 - delivery) - gap;
      ankle.y += shift;
      knee.y += shift * 0.5;
      // Make room at the hips if a downhill plant would overextend the knee.
      model.worldToLocal(origin.copy(ankle));
      model.worldToLocal(thigh.getWorldPosition(point));
      const reach = shin.position.length() + foot.position.length() - 0.001;
      const span = Math.hypot(point.x - origin.x, point.z - origin.z);
      const vertical = Math.sqrt(Math.max(0, reach * reach - span * span));
      drop = Math.max(drop, (point.y - origin.y - vertical) * model.scale.y);
    }
    model.position.y -= drop;
    for (const { thigh, shin, foot, ankle, knee, rotation } of legs) {
      knee.y -= drop * 0.5;
      solveLimb(thigh, shin, foot, ankle, knee);
      foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(rotation);
    }
  };
}
