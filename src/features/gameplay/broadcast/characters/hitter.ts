import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { fnv1a } from "@storage/hash";

import { BOX_DIRT } from "../model/field";
import { CONTACT } from "../model/hitting";
import type { HandTargets } from "../model/types";
import { soleHeight } from "./gait";
import { solveLimb } from "./grip";
import type { AnimationName } from "./types";

const { smoothstep } = MathUtils;

// Front ankle width, front foot offset, crouch depth, leg lift, hand height,
// barrel tilt. These stances are cosmetic and independent of batting ratings.
const stances = [
  { width: 0.312, open: -0.115, sink: 0.062, lift: 0.083, high: -0.039, tilt: -0.18 },
  { width: 0.229, open: 0.014, sink: 0.016, lift: 0.159, high: 0.056, tilt: 0.12 },
  { width: 0.353, open: -0.018, sink: 0.081, lift: 0.041, high: -0.058, tilt: 0.19 },
  { width: 0.266, open: 0.065, sink: 0.034, lift: 0.109, high: 0.008, tilt: -0.083 },
] as const;

export type Stance = (typeof stances)[number];

/** The box faces across the plate. Positive local X points up the line
 * to the pitcher for a right-hander. Lock the back toe, stride to a second
 * footprint, then open the hips underneath the still-loaded shoulders. */
export function hitterRig(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  id: string,
  mirror: boolean,
) {
  const stance = stances[Number.parseInt(fnv1a(id), 16) % stances.length];
  const sign = mirror ? -1 : 1;
  const hips = bones.get("hips")!;
  const spine = bones.get("spine")!;
  const chest = bones.get("upperChest")!;
  const neck = bones.get("neck")!;
  const head = bones.get("head")!;
  const eyes = new Vector3(0, 0.039, 0.086);
  const gaze = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), -sign * 0.22);
  const correction = new Quaternion();
  const turn = new Quaternion(),
    up = new Vector3(0, 1, 0),
    across = new Vector3(1, 0, 0);
  const point = new Vector3();
  const feet = [true, false].map((lead) => {
    const side = lead === mirror ? "right" : "left";
    return {
      lead,
      thigh: bones.get(side + "Thigh")!,
      shin: bones.get(side + "Shin")!,
      foot: bones.get(side + "Foot")!,
      ankle: new Vector3(),
      knee: new Vector3(),
      yaw: 0,
      roll: 0,
    };
  });
  function plant(animation: AnimationName, p: number, hitting?: HandTargets["hitting"], duck = 0) {
    const cut = animation === "swing" || animation === "miss" || animation === "practice";
    const check = animation === "check";
    const square = animation === "bunt";
    const take = animation === "take";
    const settle = animation === "settle";
    if (
      !cut &&
      !check &&
      !square &&
      !take &&
      !settle &&
      animation !== "idle" &&
      animation !== "prepare"
    )
      return;
    const weight = settle ? smoothstep(p, 0.17, 0.92) : 1;
    if (!weight) return;
    const t = cut || check || take || square ? p : 0;
    const protect = hitting?.approach === "protect";
    const size = protect ? 0.63 : hitting?.approach === "drive" ? 1.1 : 1;
    const load = smoothstep(t, 0, 0.205) * (1 - smoothstep(t, 0.205, 0.423));
    const stride = smoothstep(t, 0.137, 0.363) * (1 - smoothstep(t, 0.807, 0.982));
    const step =
      smoothstep(t, 0.023, 0.2) -
      smoothstep(t, 0.235, 0.38) +
      smoothstep(t, 0.79, 0.88) -
      smoothstep(t, 0.89, 0.985);
    const extent = cut ? size : square ? 0.75 : check ? 0.43 : 0.14;
    const drive = smoothstep(t, 0.284, 0.533) * (1 - smoothstep(t, 0.77, 0.995)) * extent;
    // Shortening up reduces the stride more than the turn. Let the belt
    // start opening as the front heel drops, then carry it round the post.
    const unwind = smoothstep(t, 0.314, 0.563);
    const release = 1 - smoothstep(t, 0.77, 0.995);
    const hipsTurn = cut
      ? ((1.031 + 0.104 * size) * unwind + 0.125 * smoothstep(t, 0.51, 0.73)) * release
      : 0.59 * drive;
    const coil = (hipsTurn - 0.133 * load) * sign;
    const opening = -stance.open * 0.81 * sign * (1 - stride);
    if (cut && t < 0.7) {
      // The authored contact keys describe bend and tilt. Fit one
      // continuous turn across them, keeping the eyes on the pitch.
      const turnIn = smoothstep(t, 0.018, 0.267) * (1 - smoothstep(t, 0.35, 0.54));
      const through = t - 0.54;
      const slope = 4.2 * through * Math.max(0, 1 - Math.abs(through) / 0.16) ** 2;
      const delta = sign * (slope - 0.22 * turnIn);
      chest.rotation.y += delta;
      neck.rotation.y -= delta;
    }
    hips.rotation.y += (coil + opening) * weight;
    // Preserve the original gaze and contact plane. The lower body starts
    // first, then the ribcage catches up as the hands clear the rear elbow.
    spine.quaternion.premultiply(turn.setFromAxisAngle(up, -(coil + opening) * weight));
    const lean = (stance.sink - 0.032) * (1 - drive) * weight;
    spine.rotation.x += lean;
    neck.rotation.x -= lean;
    // Let the hands clear the visor before bending into the outer lane.
    // The hands ride higher on a high pitch or a swing over an away
    // pitch. Stay more upright so the knob passes below the chin.
    const zone =
      hitting && (cut || square)
        ? (square ? smoothstep(t, 0.265, 0.49) : smoothstep(t, 0.39, 0.54)) *
          (1 - smoothstep(t, 0.575, 0.765))
        : 0;
    const away = zone * smoothstep(-sign * (hitting?.location[0] ?? 0), -0.01, 0.162);
    const heightOffset = (hitting?.location[1] ?? CONTACT[1]) - CONTACT[1];
    const low = zone * smoothstep(-heightOffset, 0, 0.26);
    const high = cut ? zone * smoothstep(heightOffset, 0, 0.12) : 0;
    const upright = animation === "miss" ? Math.max(high, away) : high;
    // Make space between the hands and jersey on the inner third.
    const inside = cut ? zone * smoothstep(sign * (hitting?.location[0] ?? 0), 0.055, 0.16) : 0;
    const bend = 0.215 * away + 0.07 * low - 0.14 * upright - 0.195 * inside + 0.38 * duck;
    if (duck) {
      neck.rotation.x += 0.29 * duck;
      neck.rotation.y -= sign * 0.39 * duck;
      model.position.z -= 0.079 * duck;
    }
    if (bend) {
      point.copy(across).applyQuaternion(correction.copy(hips.quaternion).invert());
      spine.quaternion.premultiply(turn.setFromAxisAngle(point, bend));
    }

    const width = model.scale.x,
      height = model.scale.y,
      depth = model.scale.z;
    const drop = stance.sink * (1 - stride) + size * 0.029 * load + 0.026 * stride;
    const transfer = cut ? 0.32 * stride + 0.68 * unwind * release : stride;
    model.position.x = sign * (-0.046 - 0.064 * load + 0.044 * transfer + 0.032 * drive) * weight;
    model.position.y -= height * (drop + 0.071 * low + 0.238 * duck) * weight;
    if (cut) {
      // Rotate around the lumbar joint, which sits forward of the root.
      // Otherwise opening the belt pulls both wrists away from the plate.
      const center = hips.rotation.y - sign * (hipsTurn - 0.59 * drive);
      model.position.x += width * spine.position.z * (Math.sin(center) - Math.sin(hips.rotation.y));
      model.position.z += depth * spine.position.z * (Math.cos(center) - Math.cos(hips.rotation.y));
    }
    const pivot =
      smoothstep(t, 0.34, 0.6) *
      (1 - smoothstep(t, 0.78, 0.99)) *
      (cut ? 0.84 + 0.32 * extent : extent);
    for (const leg of feet) {
      const { lead, ankle, knee, thigh, shin, foot } = leg;
      const yaw = sign * (lead ? 0.19 + 0.38 * stride : -0.06 + 1.04 * pivot);
      const roll = lead ? 0.198 * step : 0.49 * pivot;
      leg.yaw = yaw;
      leg.roll = roll;
      const support = soleHeight(Math.cos(roll), Math.sin(roll));
      if (lead) {
        ankle.set(
          sign *
            (stance.width + (0.402 - stance.width) * stride - 0.087 * load * (1 - stride)) *
            width,
          height * (support + stance.lift * step * size * (t > 0.7 ? 0.36 : 1)),
          depth * (0.04 + stance.open * (1 - stride)),
        );
      } else {
        // Rotate around the ball of the back foot, not the ankle bone.
        const toe = 0.165 * Math.cos(roll) - 0.08 * Math.sin(roll);
        ankle.set(
          (-0.245 * sign - toe * Math.sin(yaw)) * width,
          height * support,
          (0.212 - toe * Math.cos(yaw)) * depth,
        );
      }
      knee.set(sign * (lead ? 0.46 + drive * 0.24 : -0.31 + 0.57 * drive), 0.48, 0.93);
      ankle.y += BOX_DIRT;
      if (weight < 1) ankle.lerp(group.worldToLocal(foot.getWorldPosition(point)), 1 - weight);
      const socket = group.worldToLocal(thigh.getWorldPosition(point));
      const span = foot.position.length() + shin.position.length() - 0.001 - 0.003 * weight;
      const reach = Math.sqrt(
        Math.max(
          0,
          span ** 2 - ((socket.x - ankle.x) / width) ** 2 - ((socket.z - ankle.z) / depth) ** 2,
        ),
      );
      model.position.y -= Math.max(0, socket.y - ankle.y - height * reach);
    }
    // Correct for the changed eye height and plate depth. The eye morph
    // already supplies the last few degrees of rotation at contact.
    const focus = smoothstep(t, 0.4, 0.54) * (1 - smoothstep(t, 0.54, 0.72));
    if (focus && animation !== "practice") {
      const target = head.worldToLocal(point.fromArray(hitting?.location ?? CONTACT));
      turn.setFromUnitVectors(gaze, target.sub(eyes).normalize());
      correction.identity().rotateTowards(turn, Math.min(0.36, turn.angleTo(correction)) * focus);
      head.quaternion.multiply(correction);
    }
    for (const { ankle, knee, yaw, roll, thigh, shin, foot } of feet) {
      solveLimb(thigh, shin, foot, group.localToWorld(ankle), group.localToWorld(knee));
      foot.quaternion
        .copy(hips.quaternion)
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .invert()
        .multiply(turn.setFromAxisAngle(up, yaw * weight))
        .multiply(turn.setFromAxisAngle(across, roll * weight));
    }
  }
  return { stance, plant };
}
