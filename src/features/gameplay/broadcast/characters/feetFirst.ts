import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

import { BAG_TOP, INFIELD_HEIGHT } from "../model/field";
import { easeBetween } from "../model/pitchMotion";
import { locomotion, soleHeight } from "./gait";
import { solveLimb } from "./grip";
import { type BonePose, keyframes } from "./poses";
import { joinPlant, joinRun, type Reach } from "./slideEntry";
import { turnOnBag } from "./slideExit";

const sink: BonePose = {
  hips: [-0.18, 0.025, 0.04],
  spine: [0.16, 0, 0],
  neck: [0, -0.05, 0],
  leftThigh: [-0.96, 0, 0.04],
  leftShin: [0.95, 0, 0],
  leftFoot: [-0.24, 0, 0],
  rightThigh: [-0.27, 0, -0.18],
  rightShin: [1.32, 0, 0],
  rightFoot: [-0.51, 0, 0],
  leftUpperArm: [0.43, 0, 0.14],
  rightUpperArm: [-0.63, 0.13, 0.12],
  leftForearm: [-0.57, 0, 0],
  rightForearm: [-0.86, 0, 0],
};

const glide: BonePose = {
  hips: [-0.98, -0.075, 0.06],
  upperChest: [0.07, 0.18, -0.06],
  neck: [0.54, -0.12, 0],
  leftUpperArm: [-0.49, -0.12, -0.05],
  rightUpperArm: [0.15, 0.15, -0.67],
  leftForearm: [-0.34, 0, 0],
  rightForearm: [-0.18, 0, 0],
};
const rock: BonePose = {
  ...glide,
  hips: [-0.48, -0.1, 0.065],
  spine: [0.26, -0.03, -0.1],
  upperChest: [0.26, 0.19, 0.05],
  neck: [-0.06, 0.13, 0],
  // The balance arm stays alongside the hip until the tag clears.
  leftUpperArm: [-0.32, 0.13, -0.22],
  leftForearm: [-0.93, -0.02, -0.19],
  rightUpperArm: [0.4, 0.12, -0.12],
  rightForearm: [-0.43, 0, 0],
};
const rise: BonePose = {
  ...rock,
  hips: [0.21, -0.16, 0.04],
  neck: [-0.52, 0.29, 0],
  leftUpperArm: [-0.08, -0.2, -0.06],
  rightUpperArm: [0.21, 0.21, 0.11],
};

export function feetFirstPose(progress: number, stride: number) {
  return keyframes(
    [
      [0, locomotion(stride, false)],
      [0.19, sink],
      [0.52, glide],
      [0.71, { ...glide, hips: [-1.04, -0.12, 0.12], upperChest: [0.14, 0.28, -0.07] }],
      [
        0.76,
        {
          ...glide,
          hips: [-0.81, -0.23, 0.14],
          spine: [0.18, -0.03, -0.05],
          rightUpperArm: [0.56, 0.19, -0.45],
          leftForearm: [-0.61, 0, 0],
          neck: [0.37, 0.14, 0],
        },
      ],
      [0.828, rock],
      [0.906, rise],
      [
        1,
        {
          leftUpperArm: [0, 0, -0.48],
          rightUpperArm: [0, 0, 0.48],
          leftForearm: [0.18, 0, 0],
          rightForearm: [0.18, 0, 0],
          neck: [0, 0.24, 0],
        },
      ],
    ],
    progress,
  );
}

const pitch = new Vector3(1, 0, 0);

/** A bent-leg slide. Lower onto the outside hip, fold the trailing leg
 * underneath and roll over the heel to stand. Solve in the player's local
 * frame so the same planted cleat survives a change of heading or build. */
export function plantHeel(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  state: Reach,
) {
  joinRun(group, model, bones, state);
  const { progress: p, mirror, onBag, hook } = state;
  if (p <= 0.19) {
    model.position.y += INFIELD_HEIGHT;
    return;
  }
  const sign = mirror ? -1 : 1;
  const drop = easeBetween(p, 0.19, 0.535);
  const turn = easeBetween(p, 0.733, 0.933);
  const rise = easeBetween(p, 0.807, 0.997);
  const hips = bones.get("hips")!;
  const { x: width, y: height, z: depth } = model.scale;
  // Settle the seat of the trousers onto the clay after the knee
  // folds, then unload the hip as the runner rocks onto the heel.
  const seat = easeBetween(p, 0.415, 0.535) * (1 - easeBetween(p, 0.72, 0.815));
  const hipHeight = 0.116 - 0.05 * seat + 0.204 * turn + 0.512 * rise;
  // The hook takes the hips past the throwing lane on the folded-leg
  // side. The extended shoe curves in independently and stays anchored
  // while the torso rolls back over it. Mirror with the support leg.
  const wide = hook ? drop * (1 - easeBetween(p, 0.72, 0.844)) : 0;
  // Roll the weight over the heel toward the open side of the bag.
  // The cover's lane stays on the same side when the lead leg swaps.
  const shift = easeBetween(p, 0.72, 0.84) * (1 - easeBetween(p, 0.89, 0.975));
  const outside = 0.28 * wide - sign * 0.18 * shift;
  const tuck = easeBetween(p, 0.415, 0.65) * (1 - rise);
  // Draw the heel under the web before the last forward glide. The
  // tag can then reach the outer edge without crossing the rising toe.
  const sweep = 0.38 * wide * (1 - easeBetween(p, 0.497, 0.66));
  if (p > 0.735) {
    // Draw the balance arm behind the folded leg as the mitt lifts.
    const pull = easeBetween(p, 0.735, 0.827) * (1 - easeBetween(p, 0.91, 0.99));
    const arm = bones.get(mirror ? "leftUpperArm" : "rightUpperArm")!;
    arm.rotation.x += 0.65 * pull;
    arm.rotation.y -= sign * 0.25 * pull;
    const front = bones.get(mirror ? "rightUpperArm" : "leftUpperArm")!;
    front.rotation.x += 0.32 * pull;
    front.rotation.z -= sign * 0.17 * pull;
  }
  // After a tag short of the bag the toes need room to roll down.
  const retreat = !onBag ? 0.055 * easeBetween(p, 0.735, 0.838) : 0;
  // The sink keyframe on the v1 rig puts the pelvis at 753 mm. Its
  // ankle and knee centers seed both solves at the end of the stride.
  model.position.set(
    -sign * (0.094 * drop + outside),
    INFIELD_HEIGHT + height * (0.753 * (1 - drop) + hipHeight * drop - hips.position.y),
    -depth * (0.817 - 0.449 * turn - 0.227 * rise) * drop + 0.073 * wide,
  );
  for (const lead of [true, false]) {
    const side = lead !== mirror ? "left" : "right";
    const thigh = bones.get(side + "Thigh")!,
      shin = bones.get(side + "Shin")!,
      ankle = bones.get(side + "Foot")!;
    const angle = lead
      ? -0.43 * (1 - drop) - 1.22 * drop * (1 - turn)
      : 0.35 * (1 - drop) + 0.38 * drop * (1 - turn);
    // Clear the near edge before rolling onto the pad. The fixed glove
    // approaches from negative X even when the runner leads with the other leg.
    const top = lead && onBag ? (BAG_TOP - INFIELD_HEIGHT) * easeBetween(p, 0.425, 0.515) : 0;
    const ground = soleHeight(height * Math.cos(angle), height * Math.sin(angle));
    const point = new Vector3(
      sign *
        ((lead ? 0.259 : -0.27) * width * (1 - drop) +
          (lead ? sign * 0.025 : -width * (0.055 + 0.217 * turn) - 0.035 * tuck) * drop -
          (lead ? sweep : outside)),
      INFIELD_HEIGHT + top + ground + (lead ? 0.106 * height * (1 - drop) : 0),
      (lead ? 0.455 : -0.131) * depth * (1 - drop) +
        (lead ? -0.06 - retreat : -depth * (0.485 + 0.05 * tuck)) * drop,
    );
    const knee = new Vector3(
      sign * (lead ? 0.09 - 0.5 * (outside + sweep) : -0.64 + 0.31 * rise - outside),
      INFIELD_HEIGHT + (lead ? 0.58 : 0.155 + 0.25 * turn),
      lead ? 0.14 : -0.25 + 0.23 * turn - 0.25 * tuck,
    );
    const previous = new Vector3(
      lead ? sign * 0.188 : -sign * 0.207,
      lead ? 0.63 : 0.406,
      lead ? 0.388 : 0.211,
    ).multiply(model.scale);
    previous.y += INFIELD_HEIGHT;
    const settle = joinPlant(thigh, shin, ankle, easeBetween(p, 0.19, 0.22));
    solveLimb(
      thigh,
      shin,
      ankle,
      group.localToWorld(point),
      group.localToWorld(previous.lerp(knee, drop)),
    );
    const shoe = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert()
      .multiply(new Quaternion().setFromAxisAngle(pitch, angle));
    ankle.quaternion.copy(shoe);
    settle?.();
  }
  if (state.settle) turnOnBag(group, model, bones, state.settle, mirror, false);
}
