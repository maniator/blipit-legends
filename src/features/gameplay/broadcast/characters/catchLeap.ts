import { type Bone, MathUtils, type Object3D, Vector3 } from "three";

import type { PursuitSteps, Vec3 } from "../model/types";
import { soleHeight } from "./gait";
import { solveArm } from "./grip";

const { smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);

/** Leave the free arm out for balance through the apex. Fold the elbow
 * below the wrist as the fielder lands and brings the ball to the chest. */
export function protectCatch(
  bones: ReadonlyMap<string, Bone>,
  { group, mirror, glove, ms }: { group: Object3D; mirror: boolean; glove: Vec3; ms: number },
) {
  const weight = smoothstep(ms, 135, 495);
  if (!weight) return;
  const side = mirror ? "left" : "right";
  const sign = mirror ? 1 : -1;
  const wrist = bones.get(side + "Hand")!.getWorldPosition(new Vector3());
  const elbow = bones.get(side + "Forearm")!.getWorldPosition(new Vector3());
  const guard = group.worldToLocal(new Vector3(...glove));
  guard.x += sign * 0.224;
  guard.y -= 0.093;
  guard.z += 0.06 * Math.sin(Math.PI * weight);
  const pole = group.localToWorld(new Vector3(sign * 0.36, 0.78, 0));
  solveArm(bones, side, wrist.lerp(group.localToWorld(guard), weight), elbow.lerp(pole, weight));
}

/** Hold the takeoff shoe while the knee loads. Drive the other knee,
 * then put the shoes down in sequence and sit into the landing. */
export function catchLeap(
  { ms, launch, heading, landing, plant }: NonNullable<PursuitSteps["leap"]>,
  {
    group,
    scale,
    phase,
    leftFirst,
  }: { group: Object3D; scale: Vector3; phase: number; leftFirst: boolean },
) {
  const blend = smoothstep(ms, -440, -300);
  // The centre of mass follows gravity for 200 ms either side of receipt.
  const air = Math.max(0, 0.5 * 9.81 * (0.2 ** 2 - (ms / 1000) ** 2)) / scale.y;
  const load = 1 - smoothstep(ms, -300, -200);
  const absorb = smoothstep(ms, 200, 300) * (1 - smoothstep(ms, 300, 560));
  const hip = 0.9 + air - 0.15 * (load + absorb) + 0.04 * smoothstep(ms, 310, 560);
  const leftSupport = plant % 2 === 0 ? leftFirst : !leftFirst;
  function ankle(sign: number) {
    const drive = sign > 0 ? !leftSupport : leftSupport;
    const progress = phase - plant;
    const swing = drive ? smoothstep(progress, -0.65, 0.36) : smoothstep(progress, -1.07, -0.2);
    // The support must have finished its swing before the hips rise.
    // The other shoe trails until the driving knee comes through.
    const brace = drive ? smoothstep(ms, -295, -204) : smoothstep(ms, -396, -300);
    const weight = Math.min(smoothstep(ms, -440, -365), Math.max(swing, brace));
    const turn = smoothstep(ms, -200, 200);
    const angle = heading - group.rotation.y;
    const yaw = Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - turn);
    const knee = drive ? smoothstep(ms, -320, -45) * (1 - smoothstep(ms, -45, 245)) : 0;
    const pitch = 0.52 * knee;
    const start = new Vector3(sign * 0.14 * scale.x, 0, 0)
      .applyAxisAngle(up, heading)
      .add(new Vector3(...launch));
    const end = new Vector3(sign * 0.19 * scale.x, 0, 0)
      .applyAxisAngle(up, group.rotation.y)
      .add(new Vector3(...landing));
    const point = group.worldToLocal(start.lerp(end, turn)).divide(scale);
    point.y = soleHeight(Math.cos(pitch), Math.sin(pitch)) + air + 0.16 * knee;
    point.z += 0.16 * knee;
    return { point, yaw, pitch, weight };
  }
  return { blend, hip, ankle };
}
