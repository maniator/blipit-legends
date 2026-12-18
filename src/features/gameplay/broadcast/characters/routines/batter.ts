import { MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BOX_EDGE, PLATE_HEIGHT } from "../../model/field";
import type { Routine } from "../../model/routines";
import { BAT_LENGTH } from "../bat";
import { handBasis } from "../equipment";
import { gripHandle } from "../grip";
import { type Body, envelope, look, plant, reach } from "./body";
import { sleeveMark } from "./training";

const { smoothstep } = MathUtils;
const knob = 0.055;
const up = new Vector3(0, 1, 0);

/** The batting clip owns neutral grip positions. Record the roll and bend
 * before changing the spine, then refit both hands to the moved handle. */
function loosen(body: Body, bat: Object3D) {
  const { group, bones, front, rear } = body;
  const start = bat.quaternion.clone();
  const arms = [front, rear].map((side) => {
    const wrist = bones.get(side + "Hand")!;
    const palm = wrist.getWorldQuaternion(new Quaternion()).multiply(handBasis(wrist, side));
    const pole = bones.get(side + "Forearm")!.getWorldPosition(new Vector3());
    return { side, pole, outward: new Vector3(0, 0, -1).applyQuaternion(palm) };
  });
  return (weight: number) => {
    const axis = up.clone().applyQuaternion(bat.quaternion);
    const rotation = group.getWorldQuaternion(new Quaternion());
    const roll = rotation
      .clone()
      .multiply(bat.quaternion)
      .multiply(start.invert())
      .multiply(rotation.clone().invert());
    axis.applyQuaternion(rotation);
    for (const { side, pole, outward } of arms) {
      const lead = side === front;
      const hand = bat.localToWorld(new Vector3(0, knob + (lead ? 0 : 0.085), 0));
      const elbow = new Vector3((side === "left" ? 1 : -1) * 0.39, 1.01, 0.22);
      pole.lerp(group.localToWorld(elbow), weight);
      gripHandle(bones, side, hand, axis, outward.applyQuaternion(roll), pole);
    }
  };
}

function adjust(body: Body, { kind, time }: Routine) {
  const { front, rear, head, group, bones, sign } = body;
  const glove = kind === "gloves";
  const sleeve = kind === "sleeve";
  const garment = glove || sleeve;
  const frame = garment ? group : head;
  const q = frame.getWorldQuaternion(new Quaternion());
  const point = new Vector3(sign * 0.05, 0.073, 0.177);
  const tug = 0.023 * Math.sin(4 * Math.PI * (time - 0.5));
  if (garment) {
    const cuff = bones.get(rear + "Hand")!.getWorldPosition(new Vector3());
    const elbow = bones.get(rear + "Forearm")!.getWorldPosition(new Vector3());
    const shoulder = bones.get(rear + "UpperArm")!.getWorldPosition(new Vector3());
    if (glove) point.copy(cuff).lerp(elbow, 0.13 + tug);
    else point.copy(shoulder).lerp(elbow, 0.56 + tug * 3);
    point.add(new Vector3(sign * 0.045, -0.015, 0.056).applyQuaternion(q));
  } else {
    if (kind === "guard") point.set(sign * 0.103, 0.012 + tug, 0.036);
    frame.localToWorld(point);
  }
  const pole = group.localToWorld(new Vector3(sign * 0.43, garment ? 1.047 : 1.28, 0.34));
  reach(body, {
    side: front,
    point,
    pole,
    weight: envelope(time),
    axis: new Vector3(sign, 0, 0).applyQuaternion(q),
    outward: new Vector3(0, 0, 1).applyQuaternion(q),
  });
}

export function rehearse(body: Body, routine: Routine) {
  const { time: t, kind, target } = routine;
  const { bat, spine, head, neck, sign, chest } = body;
  if (!bat || kind === "practice") return;
  const w = envelope(t);
  const release = loosen(body, bat);
  const axis = up.clone().applyQuaternion(bat.quaternion);
  const grip = bat.position.clone().addScaledVector(axis, knob);
  let pole = 0;
  if (target) look(body, { target, weight: w });
  switch (kind) {
    case "step-out": {
      const step = (start: number) =>
        smoothstep(t, start, start + 0.22) * (1 - smoothstep(t, 0.78 - start, 1 - start));
      const length = BOX_EDGE + 0.23 - Math.abs(body.group.position.x);
      const front = length * step(0.22);
      const rear = length * step(0);
      const shift = plant(body, { front, rear, length, drop: 0.21 * Math.abs(front - rear) });
      grip.add(shift);
      neck.rotation.y -= sign * w * 0.43;
      head.rotation.x += 0.22 * w;
      chest.rotation.z += sign * w * 0.12;
      break;
    }
    case "weight":
    case "plate": {
      // Reach the plate with the barrel lip, compensating for the lip's
      // radius. Bend the knees and hinge over the hips, not the wrists.
      const dip =
        kind === "weight"
          ? w
          : w * (1 - 0.084 * Math.sin(Math.PI * smoothstep(t, 0.41, 0.57)) ** 2);
      plant(body, { drop: 0.163 * dip });
      spine.rotation.x += 0.51 * dip;
      neck.rotation.y -= sign * dip * 1.06;
      head.rotation.x += 0.31 * dip;
      const end = new Vector3(sign * 0.065, -0.871, 0.487).normalize();
      const tip =
        kind === "weight"
          ? sleeveMark(sign)
          : new Vector3(sign * 0.089, PLATE_HEIGHT + 0.014, 0.755);
      grip.lerp(tip.addScaledVector(end, knob - BAT_LENGTH), dip);
      axis
        .multiplyScalar((1 - dip) ** 2)
        .addScaledVector(new Vector3(-sign * 0.32, 0.03, 1.27), 2 * dip * (1 - dip))
        .addScaledVector(end, dip * dip)
        .normalize();
      pole = dip;
      break;
    }
    case "guard":
    case "helmet":
    case "gloves":
    case "sleeve":
    case "inspect": {
      const scan = kind === "inspect";
      head.rotation.x += w * (scan ? 0.19 : 0.145);
      neck.rotation.y -= sign * w * (scan ? 1.26 : 0.89);
      grip.lerp(new Vector3(-sign * 0.258, scan ? 1.135 : 1.152, 0.288), w);
      axis
        .lerp(
          new Vector3(scan ? sign * 0.84 : -sign * 0.5, scan ? 0.44 : 0.79, scan ? 0.24 : 0.034),
          w,
        )
        .normalize();
      pole = w * 0.62;
      break;
    }
    case "stretch":
      chest.rotation.z += sign * w * 0.141;
      spine.rotation.x -= w * 0.114;
      grip.lerp(new Vector3(-sign * 0.06, 1.85, 0.31), w);
      axis.lerp(new Vector3(sign * 0.76, 0.52, 0.3), w).normalize();
      break;
    case "ball":
      chest.rotation.z -= sign * 0.105 * w;
      head.rotation.x += 0.137 * w;
      break;
    case "called-strike":
      head.rotation.z += sign * 0.12 * w;
      break;
    case "swinging-strike":
      head.rotation.x += 0.19 * w;
      neck.rotation.y += sign * (0.14 * Math.sin(t * Math.PI * 4) - 0.52) * w;
      break;
    case "foul":
      head.rotation.x -= 0.2 * w;
      break;
  }
  bat.position.copy(grip).addScaledVector(axis, -knob);
  bat.quaternion.setFromUnitVectors(up, axis);
  release(pole);
  if (["gloves", "sleeve", "helmet", "guard"].includes(kind)) adjust(body, routine);
}
