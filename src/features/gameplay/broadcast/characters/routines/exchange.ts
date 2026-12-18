import { MathUtils, Quaternion, Vector3 } from "three";

import type { Routine } from "../../model/routines";
import { benchMark } from "../../model/sideline";
import { type Body, plant, reach } from "./body";

const { smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);

/** Both actors solve to the same world-space object. The bat lives on
 * the incoming hitter for its entire trip from the rack to the plate. */
export function exchangeBat(body: Body, { kind, time: t }: Routine) {
  const { group, bat, head, neck, spine } = body;
  const team = group.position.x > 0 ? 0 : 1;
  const side = team === 0 ? 1 : -1;
  const lift = smoothstep(t, 0.18, 0.47);
  const turn = smoothstep(t, 0.26, 0.5);
  const knob = new Vector3(...benchMark(team, { along: 16.01, outside: 8.73, height: 0.94 }));
  knob.lerp(new Vector3(...benchMark(team, { along: 16.81, outside: 9.025, height: 1.145 })), lift);
  knob.y += 0.31 * Math.sin(Math.PI * lift);
  const angle = Math.PI - turn * 2.36;
  const axis = new Vector3(
    0.1 * side * Math.sin(angle),
    Math.cos(angle),
    -Math.sin(angle),
  ).normalize();
  const rotation = group.getWorldQuaternion(new Quaternion());
  if (kind === "offer-bat") {
    const crouch = smoothstep(t, 0, 0.16) * (1 - lift);
    const grasp = smoothstep(t, 0, 0.18) * (1 - smoothstep(t, 0.67, 0.84));
    plant(body, { drop: 0.16 * crouch });
    neck.rotation.y += side * 1.25 * crouch;
    spine.rotation.y += side * 0.77 * crouch;
    head.rotation.x += 0.31 * grasp;
    reach(body, {
      side: side > 0 ? "left" : "right",
      point: knob.addScaledVector(axis, 0.18 - 0.128 * crouch),
      axis,
      pole: group.localToWorld(new Vector3(side * 0.475, 1, -0.08)),
      outward: new Vector3(side, 0, 0.3).applyQuaternion(rotation),
      weight: grasp,
    });
    return;
  }
  if (!bat) return;
  const carry = smoothstep(t, 0.72, 1);
  const restPosition = bat.position.clone();
  const restRotation = bat.quaternion.clone();
  bat.visible = true;
  bat.position.copy(group.worldToLocal(knob)).lerp(restPosition, carry);
  bat.quaternion
    .setFromUnitVectors(up, axis.clone().applyQuaternion(rotation.clone().invert()))
    .slerp(restRotation, carry);
  const grasp = smoothstep(t, 0.43, 0.59);
  head.rotation.x += 0.25 * grasp * (1 - carry);
  if (!grasp) return;
  reach(body, {
    side: body.rear,
    point: bat.localToWorld(new Vector3(0, 0.08, 0)),
    axis: up.clone().applyQuaternion(bat.quaternion).applyQuaternion(rotation),
    pole: group.localToWorld(new Vector3(-body.sign * 0.43, 1.06, -0.13)),
    outward: new Vector3(-body.sign, 0, -0.35).applyQuaternion(rotation),
    weight: grasp,
  });
}
