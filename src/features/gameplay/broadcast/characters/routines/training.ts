import {
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector2,
  Vector3,
} from "three";

import type { Routine } from "../../model/routines";
import { BAT_LENGTH } from "../bat";
import type { Body } from "./body";

export function trainingSleeve() {
  const section = [
    [0.034, -0.042],
    [0.055, -0.042],
    [0.061, -0.036],
    [0.061, -0.026],
    [0.056, -0.024],
    [0.056, 0.024],
    [0.061, 0.026],
    [0.061, 0.036],
    [0.055, 0.042],
    [0.034, 0.042],
    [0.034, -0.042],
  ];
  const sleeve = new Mesh(
    new LatheGeometry(
      section.map(([r, y]) => new Vector2(r, y)),
      20,
    ),
    new MeshStandardMaterial({ color: 0xd8542b, roughness: 0.64 }),
  );
  sleeve.name = "trainingSleeve";
  sleeve.visible = false;
  return sleeve;
}

export const sleeveMark = (sign: number) => new Vector3(sign * 0.089, 0.05, 0.755);

/** A single sleeve stays on the turf until the barrel dips into it.
 * Slide it up the barrel and reverse that path before leaving the circle. */
export function positionSleeve(body: Body, routine?: Routine) {
  const { sleeve, bat, group, sign } = body;
  if (!sleeve || !bat) return;
  sleeve.visible = true;
  const time =
    routine?.kind === "weight"
      ? routine.removing
        ? 1 - routine.time
        : routine.time
      : routine?.weighted
        ? 1
        : 0;
  const mounted = MathUtils.smoothstep(time, 0.43, 0.56);
  const mark = group.localToWorld(sleeveMark(sign));
  sleeve.position.copy(bat.worldToLocal(mark)).lerp(new Vector3(0, BAT_LENGTH - 0.165, 0), mounted);
  sleeve.quaternion
    .copy(bat.getWorldQuaternion(new Quaternion()))
    .invert()
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI))
    .slerp(new Quaternion(), mounted);
}
