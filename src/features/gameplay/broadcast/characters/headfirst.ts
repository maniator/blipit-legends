import { type Bone, type Object3D, Vector3 } from "three";

import { BAG_SIZE, BAG_TOP, INFIELD_HEIGHT } from "../model/field";
import { easeBetween } from "../model/pitchMotion";
import { prone } from "./dive";
import { locomotion, soleHeight } from "./gait";
import { facePalm, solveArm, solveLimb } from "./grip";
import { type BonePose, keyframes } from "./poses";
import { joinPlant, joinRun, type Reach, unwindShin } from "./slideEntry";
import { turnOnBag } from "./slideExit";

// Load the front knee and push off the other toe before extending.
// The hands and shoulders lead. Keep the legs trailing through contact,
// then bring a knee underneath the pelvis to push back up.
const push: BonePose = {
  hips: [0.72, 0.03, -0.065],
  upperChest: [0.19, 0, 0],
  neck: [-0.67, 0, 0],
  leftThigh: [-1.58, 0, 0.18],
  leftShin: [1.28, 0, 0],
  leftFoot: [-0.36, 0, 0],
  rightThigh: [0.37, 0, -0.11],
  rightShin: [0.57, 0, 0],
  rightFoot: [-0.86, 0, 0],
  leftUpperArm: [-1.04, 0, 0.2],
  leftForearm: [-0.58, 0, 0],
  rightUpperArm: [-0.49, 0, -0.17],
  rightForearm: [-0.72, 0, 0],
};
const flat: BonePose = {
  ...prone.extended,
  hips: [1.36, -0.035, 0.025],
  neck: [-0.67, 0, 0],
  upperChest: [-0.085, 0, -0.055],
  leftThigh: [0.12, 0, 0.065],
  rightThigh: [0.22, 0, -0.09],
  leftShin: [0.32, 0, 0],
  rightShin: [0.55, 0, 0],
};
export function headfirstPose(progress: number, stride: number) {
  const gait = locomotion(stride, false);
  const standing: BonePose = {
    leftUpperArm: [0, 0, -0.48],
    rightUpperArm: [0, 0, 0.48],
    leftForearm: [0.18, 0, 0],
    rightForearm: [0.18, 0, 0],
  };
  const rise = {
    ...standing,
    hips: [0.29, 0, 0] as const,
    neck: [-0.28, 0, 0] as const,
    leftThigh: prone.rise.leftThigh,
    leftShin: prone.rise.leftShin,
    leftFoot: prone.rise.leftFoot,
    rightThigh: prone.rise.rightThigh,
    rightShin: prone.rise.rightShin,
    rightFoot: prone.rise.rightFoot,
  };
  return keyframes(
    [
      [0, gait],
      [0.19, push],
      [0.46, prone.extended],
      [0.67, flat],
      [0.765, flat],
      [0.82, prone.brace],
      [0.87, prone.tuck],
      [0.89, prone.transfer],
      [0.915, prone.step],
      // Drop the elbows back toward the ribs once the supporting hands
      // lift. The dive's outstretched arms would swing into the tagger.
      [
        0.946,
        {
          ...prone.drive,
          leftUpperArm: [-0.6, 0, -0.32],
          rightUpperArm: [-0.6, 0, 0.32],
          leftForearm: [-0.5, 0, 0],
          rightForearm: [-0.5, 0, 0],
        },
      ],
      [0.967, rise],
      [1, standing],
    ],
    progress,
  );
}

/** The group travels along the runner's path and comes to rest at the
 * hand contact. Offset the torso behind the reach, then move it forward
 * under the planted arm. Never drag the whole athlete by the ankles. */
export function reachBase(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  state: Reach,
) {
  const { progress: p, mirror, onBag, settle: exit } = state;
  const sign = mirror ? -1 : 1;
  joinRun(group, model, bones, state);
  const reach = easeBetween(p, 0.09, 0.55);
  const recover = easeBetween(p, 0.795, 0.984);
  const release = easeBetween(p, 0.918, 0.957);
  const plant = reach * (1 - release);
  const length = model.scale.z * 0.985 - (onBag ? 0 : 0.055);
  model.position.z = -length * reach * (1 - recover);
  model.position.x = -sign * 0.107 * reach * (1 - recover);
  model.position.y += INFIELD_HEIGHT;
  // The knees take the weight as the lead toe leaves the ground.
  model.position.y += 0.012 * easeBetween(p, 0.79, 0.8) * (1 - easeBetween(p, 0.8, 0.806));
  // Stand astride the edge after a safe slide. When tagged short,
  // leave room for both sets of toes to roll down on the dirt.
  if (onBag) model.position.x -= sign * 0.154 * easeBetween(p, 0.928, 0.972);
  else model.position.z -= 0.205 * easeBetween(p, 0.89, 0.952);
  if (onBag && p > 0.803) {
    // Stay over the supporting palm until the cleat has taken the load.
    const lean = easeBetween(p, 0.868, 0.899) * (1 - easeBetween(p, 0.899, 0.953));
    bones.get("spine")!.rotation.x += 0.3 * lean;
    bones.get("neck")!.rotation.x -= 0.22 * lean;
    // Rock over the trailing knee while keeping the toe planted.
    const kneel = 0.055 * easeBetween(p, 0.805, 0.82) * (1 - easeBetween(p, 0.9, 0.93));
    bones.get(mirror ? "leftShin" : "rightShin")!.rotation.x += kneel;
    const rear = bones.get(mirror ? "leftFoot" : "rightFoot")!;
    rear.rotation.x -= kneel;
    const trailing = group.worldToLocal(rear.getWorldPosition(new Vector3()));
    const m = rear.matrixWorld.elements;
    model.position.y +=
      easeBetween(p, 0.803, 0.809) * (INFIELD_HEIGHT + soleHeight(m[5], -m[9]) - trailing.y);
    const side = mirror ? "right" : "left";
    const ankle = bones.get(side + "Foot")!;
    const thigh = bones.get(side + "Thigh")!,
      calf = bones.get(side + "Shin")!;
    const weight = easeBetween(p, 0.803, 0.901);
    const foot = group.localToWorld(
      new Vector3(sign * 0.105, BAG_TOP + 0.089 * model.scale.y, -0.07),
    );
    const anchor = ankle.getWorldPosition(new Vector3()).lerp(foot, weight);
    // Tuck the cleat under the pelvis, then clear the bag. Start the
    // knee pole at the actual kneeling pose and guide it outside the ribs.
    anchor.y -= 0.08 * Math.sin(Math.PI * weight) * (1 - easeBetween(p, 0.851, 0.873));
    const turn = easeBetween(p, 0.82, 0.856);
    const pole = new Vector3(
      sign * 0.44,
      0.14 + 0.35 * turn,
      -1.08 + 0.437 * turn + 0.88 * easeBetween(p, 0.85, 0.937),
    );
    const knee = calf
      .getWorldPosition(new Vector3())
      .lerp(group.localToWorld(pole), easeBetween(p, 0.803, 0.834));
    const settle = joinPlant(thigh, calf, ankle, easeBetween(p, 0.803, 0.816));
    solveLimb(thigh, calf, ankle, anchor, knee);
    const flat = unwindShin(bones.get("hips")!, thigh, calf, ankle, weight);
    ankle.quaternion.slerp(flat, weight);
    settle?.();
  }
  if (plant) supportHands(group, model, bones, state, plant);
  if (exit) turnOnBag(group, model, bones, exit, mirror, true);
}

function supportHands(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { progress: p, mirror, onBag, settle: exit }: Reach,
  plant: number,
) {
  const sign = mirror ? -1 : 1;
  const forward = group.getWorldDirection(new Vector3());
  // Keep the palm on the opposite half of the bag as the cleat lands.
  const room = onBag ? 0.088 * easeBetween(p, 0.826, 0.898) : 0;
  for (const side of ["left", "right"] as const) {
    const lead = (side === "right") === mirror;
    const shoulder = bones.get(side + "UpperArm")!,
      wrist = bones.get(side + "Hand")!;
    const point = group.worldToLocal(shoulder.getWorldPosition(new Vector3()));
    // A runner tagged short is still reaching. Let that wrist settle
    // onto the clay after the sweep, before the palms take the load.
    const lift = lead && !onBag ? 0.016 * (1 - easeBetween(p, 0.72, 0.765)) : 0;
    const height = (lead && onBag ? BAG_TOP : INFIELD_HEIGHT) + 0.03 * model.scale.y + lift;
    // Bring the elbow forward as the knee passes it. On a caught
    // attempt the unweighted hand also swings clear of the rising knee.
    const clear = onBag ? 0 : 0.275 * easeBetween(p, 0.886, 0.923);
    // Plant the trailing palm outside the bag, including the outstretched
    // thumb. A caught runner has only the near strip of dirt to reach for.
    const edge = BAG_SIZE / 2 + 0.135 * model.scale.x;
    const target = new Vector3(
      lead ? sign * (0.03 - room) : -sign * edge,
      height,
      lead ? (onBag ? -0.075 : -0.11 + clear) : point.z + 0.26 - 0.18 * easeBetween(p, 0.7, 0.85),
    );
    const pole = new Vector3(
      point.x + (lead ? sign : -sign) * 0.32,
      point.y + 0.04,
      point.z + 0.025 + (lead ? 0.72 * easeBetween(p, 0.845, 0.886) : 0),
    );
    // Once the weight transfers to the shoe, blend out the support pose
    // in joint space. Chasing a rising wrist can flip a straight elbow.
    const free = exit ? easeBetween(p, 0.924, 0.957) : 0;
    const relaxed = joinPlant(shoulder, bones.get(side + "Forearm")!, wrist, 1 - free);
    const grip = exit ? 1 - easeBetween(0.924, 0.918, 0.957) : plant;
    const hand = wrist.getWorldPosition(new Vector3()).lerp(group.localToWorld(target), grip);
    const elbow = bones.get(side + "Forearm")!.getWorldPosition(new Vector3());
    solveArm(bones, side, hand, elbow.lerp(group.localToWorld(pole), grip));
    const neutral = wrist.quaternion.clone();
    facePalm(bones, side, new Vector3(0, -1, 0), forward);
    wrist.quaternion.slerp(neutral, 1 - grip);
    relaxed?.();
  }
}
