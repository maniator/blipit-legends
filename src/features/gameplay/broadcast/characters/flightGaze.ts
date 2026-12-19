import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import type { AnimatedPlayer, Vec3 } from "../model/types";

type Flight = NonNullable<NonNullable<AnimatedPlayer["defense"]>["flight"]>;
const { clamp, lerp, smoothstep } = MathUtils;

export function flightGaze(group: Object3D, bones: ReadonlyMap<string, Bone>) {
  const spine = bones.get("spine")!;
  const chest = bones.get("upperChest")!;
  const neck = bones.get("neck")!;
  const head = bones.get("head")!;
  const vertical = new Vector3(0, 1, 0);
  const right = new Vector3(1, 0, 0);
  const yaw = new Quaternion();
  const pitch = new Quaternion();
  const target = new Vector3();
  const point = new Vector3();
  function rotate(bone: Bone, turn: number, lift: number) {
    yaw.setFromAxisAngle(vertical, turn);
    pitch.setFromAxisAngle(right, -lift);
    bone.quaternion.multiply(yaw).multiply(pitch);
  }

  return (ball: Vec3, { shoulder, receive, approach }: Flight, glove?: Vec3) => {
    group.worldToLocal(head.getWorldPosition(point));
    group.worldToLocal(target.fromArray(approach ?? ball)).sub(point);
    const range = Math.hypot(target.x, target.z);
    let turn = Math.atan2(target.x, target.z);
    const elevation = Math.atan2(target.y, range);
    // The runner looks over the same shoulder when the flight crosses
    // the back of the cap, independent of playback or seek direction.
    if (shoulder * turn < 0) turn *= 1 - 2 * smoothstep(Math.abs(turn), 1.45, 2.48);
    let lift = elevation;
    if (glove && receive > 0) {
      group.worldToLocal(target.fromArray(approach ? glove : ball)).sub(point);
      const palm = Math.atan2(target.x, Math.max(0.12, target.z));
      const across = smoothstep(Math.abs(turn - palm), 1.7, 3.1);
      const t = smoothstep(receive, 0, 0.58 + 0.42 * across);
      turn = lerp(turn, palm, t);
      lift = lerp(elevation, Math.atan2(target.y, Math.hypot(target.x, target.z)), t);
      // When the pocket is across the body, track over the brim rather
      // than sweeping through the horizon and back up to the ball.
      lift = Math.min(1.25, lift + 0.55 * across * Math.sin(Math.PI * t));
    }
    const twist = clamp(0.5 * turn, -1.12, 1.12);
    const lean = Math.max(0, lift - 0.55) * 0.56;
    rotate(spine, twist * 0.48, 0);
    rotate(chest, twist * 0.52, lean);
    // Compute residual elevation in the turned upper body's space.
    // Yaw first, then lift the chin, even when looking sideways.
    target.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift));
    group.localToWorld(target).sub(group.getWorldPosition(point));
    target.add(neck.getWorldPosition(point));
    neck.parent!.worldToLocal(target).sub(neck.position);
    const residual = Math.atan2(target.x, target.z);
    const up = Math.atan2(target.y, Math.hypot(target.x, target.z));
    neck.quaternion.identity();
    rotate(neck, clamp(residual, -1.31, 1.31), clamp(up, -0.82, 1.04));
  };
}
