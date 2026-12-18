import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BAG_TOP, BASES, headingTo, INFIELD_HEIGHT } from "../model/field";
import type { HandTargets } from "../model/types";
import { solveLimb } from "./grip";

const { smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);

function setCleat(
  thigh: Bone,
  shin: Bone,
  foot: Bone,
  ankle: Vector3,
  pole: Vector3,
  facing: Quaternion,
  weight: number,
) {
  const rotation = thigh.quaternion
    .clone()
    .multiply(shin.quaternion)
    .multiply(foot.quaternion)
    .slerp(facing, weight);
  solveLimb(thigh, shin, foot, ankle, pole);
  foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(rotation);
}

/** Put the back foot on the pad and the other on the dirt in front.
 * Lift the returning shoe clear of the edge, load the legs, then hand
 * each foot back to the matching support phase of the running gait. */
export function pushFromBag(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { base, departing }: NonNullable<HandTargets["tagUp"]>,
  mirror: boolean,
) {
  const bag = new Vector3(...BASES[base]);
  const d = group.position.distanceTo(bag);
  // Ground the foot against the rendered clay as the runner steps
  // back to the base. Blend back into the open running stride.
  model.position.y += INFIELD_HEIGHT * (1 - smoothstep(d, 0.75, 1.15));
  const weight = departing ? 1 - smoothstep(d, 0.28, 0.79) : 1 - smoothstep(d, 0.4, 1.15);
  if (!weight) return;
  const heading = headingTo(BASES[base], BASES[base + 1]);
  const facing = bones
    .get("hips")!
    .getWorldQuaternion(new Quaternion())
    .invert()
    .multiply(new Quaternion().setFromAxisAngle(up, heading));
  const drop = weight * 0.14 * (departing ? 1 - smoothstep(d, 0, 0.33) : 1);
  model.position.y -= drop;
  for (const side of ["left", "right"]) {
    const thigh = bones.get(side + "Thigh")!,
      shin = bones.get(side + "Shin")!,
      foot = bones.get(side + "Foot")!;
    const lead = (side === "right") === mirror;
    const sign = side === "left" ? 1 : -1;
    const lift = lead ? 0 : Math.sin(weight * Math.PI) * (departing ? 0.042 : 0.13);
    const mark = new Vector3(
      sign * 0.115,
      (lead ? INFIELD_HEIGHT : BAG_TOP) + 0.09 * model.scale.y,
      lead ? 0.36 : -0.035,
    )
      .applyAxisAngle(up, heading)
      .add(bag);
    const ankle = foot.getWorldPosition(new Vector3());
    ankle.y += drop;
    ankle.lerp(mark, weight);
    ankle.y += lift;
    // The shoulders watch the catch while the knees face down the
    // baseline. Swing the rear cleat around the loaded shin.
    if (departing) ankle.add(new Vector3(sign * lift, 0, 0).applyAxisAngle(up, heading));
    const pole = new Vector3(sign * 0.26, 0.52, 1);
    const forward = pole.clone().applyAxisAngle(up, heading).add(group.position);
    group.localToWorld(pole).lerp(forward, weight);
    setCleat(thigh, shin, foot, ankle, pole, facing, weight);
  }
}

/** Plant the inside foot on the pad while the hips pass over it. The
 * stride and heading remain relative to the route, the cleat stays fixed
 * in world space during support. */
export function touchBag(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  hands: HandTargets,
) {
  const { corner, throughFirst } = hands;
  const metres = corner?.metres ?? throughFirst!;
  const w = smoothstep(metres, -0.96, -0.36) * (1 - smoothstep(metres, 0.28, 0.92));
  if (!w) return;
  const thigh = bones.get("leftThigh")!,
    shin = bones.get("leftShin")!,
    foot = bones.get("leftFoot")!;
  model.position.y += w * 0.047;
  const [x, , z] = BASES[corner?.base ?? 1];
  const mark = new Vector3(x, BAG_TOP + 0.089 * model.scale.y, z);
  const target = new Quaternion();
  if (corner) {
    // The inside edge is left of the path tangent, independent of the box.
    mark.add(new Vector3(0.088, 0, -0.068).applyAxisAngle(up, corner.heading));
    target.setFromAxisAngle(up, corner.heading - group.rotation.y);
  } else {
    mark.x -= 0.065;
    mark.z -= 0.163;
  }
  const ankle = foot.getWorldPosition(new Vector3()).lerp(mark, w);
  const pole = group.localToWorld(new Vector3(0.32, 0.56, 1));
  setCleat(thigh, shin, foot, ankle, pole, target, w);
}
