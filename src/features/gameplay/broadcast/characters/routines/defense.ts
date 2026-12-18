import { MathUtils, Quaternion, Vector3 } from "three";

import type { Routine } from "../../model/routines";
import type { Vec3 } from "../../model/types";
import { solveArm } from "../grip";
import { type Body, envelope, look, plant, reach } from "./body";

interface Socket {
  pocket?: boolean;
  offset: Vec3;
  weight: number;
  turn?: number;
}

/** Aim the actual palm or pocket, with the fingers outside the leather.
 * Offset is relative to the moving chest instead of a fixed world point. */
function hold(body: Body, { pocket, offset, weight, turn = 0 }: Socket) {
  const { chest, bones, group, sign } = body;
  const side = pocket ? body.front : body.rear;
  const socket = pocket ? body.mitt : group.getObjectByName("throwingPalm");
  if (!socket) return;
  const wrist = bones.get(side + "Hand")!;
  const joints = [bones.get(side + "UpperArm")!, bones.get(side + "Forearm")!, wrist];
  const prior = joints.map((j) => j.quaternion.clone());
  const rotation = chest.getWorldQuaternion(new Quaternion());
  if (pocket)
    rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), sign * Math.PI));
  if (turn) rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), sign * turn));
  const contact = pocket ? new Vector3(0, 0.105, 0.083) : new Vector3(0, 0.099, 0.055);
  const target = chest
    .localToWorld(new Vector3(...offset))
    .sub(contact.clone().applyQuaternion(rotation));
  const pole = chest.localToWorld(new Vector3((pocket ? 1 : -1) * sign * 0.41, -0.22, 0.016));
  solveArm(bones, side, target, pole);
  wrist.quaternion.copy(
    wrist
      .parent!.getWorldQuaternion(new Quaternion())
      .invert()
      .multiply(rotation)
      .multiply(socket.quaternion.clone().invert()),
  );
  joints.forEach((j, i) => j.quaternion.slerp(prior[i], 1 - weight));
  return socket.localToWorld(contact);
}

export function prepareDefense(body: Body, { kind, time: t, target }: Routine): Vec3 | undefined {
  const { head, chest, neck, spine, sign, rear, bones } = body;
  const w = envelope(t);
  const wave = Math.sin(t * Math.PI * 4);
  if (target) look(body, { target, weight: w });
  switch (kind) {
    case "cap":
    case "mask": {
      const cap = kind === "cap";
      head.rotation.x += w * (0.135 + wave * 0.038);
      neck.rotation.y -= sign * 0.12 * w;
      const point = cap
        ? new Vector3(-sign * 0.04, 0.065, 0.169)
        : new Vector3(-sign * 0.093, 0.028, 0.114);
      const q = head.getWorldQuaternion(new Quaternion());
      reach(body, {
        side: rear,
        point: head.localToWorld(point),
        weight: w,
        axis: new Vector3(-sign, 0, 0).applyQuaternion(q),
        outward: new Vector3(0, 0, 1).applyQuaternion(q),
        pole: chest.localToWorld(new Vector3(-sign * 0.43, 0.017, 0.32)),
      });
      break;
    }
    case "grip":
    case "glove": {
      const show =
        kind === "grip"
          ? MathUtils.smoothstep(t, 0.26, 0.45) * (1 - MathUtils.smoothstep(t, 0.55, 0.77))
          : 0;
      head.rotation.x += w * 0.23;
      hold(body, {
        pocket: true,
        weight: w,
        offset: [sign * (0.029 + show * 0.126), -0.045, 0.353],
      });
      const ball = hold(body, {
        weight: w,
        offset: [-sign * (0.012 + show * 0.133), -0.074 + show * 0.074, 0.337],
        turn: 0.32 * wave,
      });
      if (show && ball) return ball.toArray();
      break;
    }
    case "mound":
      head.rotation.x += w * 0.36;
      spine.rotation.x += w * 0.17;
      neck.rotation.y += sign * w * (0.24 + 0.08 * wave);
      plant(body, { drop: 0.025 * w, sway: sign * 0.069 * w });
      break;
    case "sign":
      head.rotation.x += w * (0.13 + 0.094 * wave);
      spine.rotation.x += w * 0.167;
      neck.rotation.x -= w * 0.13;
      break;
    case "signal": {
      plant(body, { drop: 0.031 * w, sway: -sign * 0.06 * w });
      hold(body, { pocket: true, weight: w, offset: [sign * 0.16, -0.173, 0.305] });
      hold(body, { weight: w, offset: [-sign * 0.055, -0.406, 0.217], turn: Math.PI - 0.09 });
      // The bare hand signs between the thighs, shielded by the mitt.
      const index = bones.get(rear + "Finger2_1");
      const middle = bones.get(rear + "Finger3_1");
      const straight = new Quaternion();
      index?.quaternion.slerp(straight, w);
      middle?.quaternion.slerp(straight, w * (0.5 + wave * 0.5));
      break;
    }
    case "shift":
    case "check-coach":
      plant(body, { drop: 0.046 * w, sway: sign * (kind === "shift" ? 0.104 : 0.056) * w });
      spine.rotation.x += w * 0.14;
      chest.rotation.z += sign * w * 0.08;
      break;
    case "stretch":
      spine.rotation.z += sign * 0.17 * w;
      neck.rotation.z -= sign * 0.13 * w;
      hold(body, { weight: w, offset: [sign * 0.172, 0.208, 0.288] });
      hold(body, { pocket: true, weight: w, offset: [sign * 0.041, 0.045, 0.321] });
      break;
    case "talk":
      head.rotation.x += wave * w * 0.062;
      hold(body, { weight: w, offset: [-sign * 0.237, -0.083, 0.358 + wave * 0.037], turn: 0.9 });
      break;
  }
}
