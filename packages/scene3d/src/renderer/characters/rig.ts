import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from "three";

import { LOOSE_GRIP as LOOSE } from "../../motion/skeleton";
import skeletonRest from "../../motion/skeletonRest.json";
import {
  type BoneName,
  BONES,
  type Quat,
  type SkeletonRest,
  type SolvedPose,
} from "../../motion/types";
import rig from "./rig.json";

const REST = skeletonRest as unknown as SkeletonRest;

export const MORPHS: readonly string[] = rig.morphs;
export const ZONES: readonly string[] = rig.zones;
/** Bone order used by the skin indices in the model files. */
export const RIG_BONES: readonly string[] = [
  ...Object.keys(REST.bones),
  ...rig.helpers.map((h) => h.name),
];

const position = (name: string): readonly number[] =>
  name in REST.bones
    ? REST.bones[name as BoneName].position
    : (rig.helpers.find((h) => h.name === name)?.position ?? [0, 0, 0]);

const mirrorName = (name: string) => name.replace(/_([lr])$/, (_, s) => (s === "l" ? "_r" : "_l"));
/** Skin indices after reflecting a left-hand part to the right side. */
export const MIRRORED_BONES = RIG_BONES.map((name) => RIG_BONES.indexOf(mirrorName(name)));

const direction = (from: string, to: string): Vector3 => {
  const a = position(from);
  const b = position(to);
  return new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
};

/** Direction from a joint to the next one along the limb, in the bind pose. */
const limbAxis = (driver: string): Vector3 => {
  const side = driver.slice(-2);
  const next: Record<string, string> = { thigh: "calf", upperarm: "lowerarm" };
  const stem = driver.slice(0, -2);
  const [from, to] =
    stem === "hand" ? [`lowerarm${side}`, driver] : [driver, `${next[stem] ?? stem}${side}`];
  return direction(from, to);
};

const IDENTITY = new Quaternion();
const twist = new Quaternion();
const holding = new Quaternion();

/** The part of `q` that turns about `axis`. */
export const twistAbout = (q: Quaternion, axis: Vector3, out: Quaternion): Quaternion => {
  const along = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  out.set(axis.x * along, axis.y * along, axis.z * along, q.w);
  return out.lengthSq() < 1e-10 ? out.identity() : out.normalize();
};

interface Helper {
  bone: Bone;
  driver: Bone;
  mode: string;
  share: number;
  axis: Vector3;
  finger: FingerJoint | null;
}

/** How one finger joint is turned when the hand hangs loose, makes a fist, or holds a bat or a ball. */
interface FingerJoint {
  side: "l" | "r";
  /** Which finger, as `Fingers` counts them; -1 for the thumb. */
  nth: number;
  /** Held out, for its share in the spread of the fingers. */
  straight: Quaternion;
  loose: Quaternion;
  fist: Quaternion;
  /** Around a handle, for each of the angles in `LEANS`. */
  held: readonly Quaternion[];
  /** On a ball held in the fingertips. */
  ball: Quaternion;
}

/** Which way a handle runs through a hand, and how surely the hand is on it. */
export interface Hold {
  /** Degrees that the thumb's side of the handle lies toward the fingertips, from square. */
  lean: number;
  /** 0 is a hand that has nothing to do with the bat, 1 one that is closed around it. */
  share: number;
  /** How far the fingers are spread to take the bat or let it go, before they close on it. */
  open: number;
}

const DEGREES = Math.PI / 180;
/** How far the pose turns the knuckles and the thumb when a hand is closed. */
const FULL_GRIP: Record<string, number> = { fingers: 80 * DEGREES, thumb: 30 * DEGREES };
/** How much of its curl a hand gives up to take something. */
const WIDE = 0.8;
const LEANS: readonly number[] = rig.leans;

const quaternion = (values: readonly number[]): Quaternion => new Quaternion().fromArray(values);

const FINGERS = ["index", "middle", "ring", "pinky"];
/** How far a finger held out goes from loose to flat. */
const STRAIGHT = 0.9;
/** Degrees that each finger held out points away from the middle of the hand. */
const SPREAD = [9, 0, -8, -18];

/** Fingers are spread at the knuckles, about a line through the palm. */
const spreadOf = (name: string, nth: number): Quaternion => {
  const side = name.slice(-1);
  if (nth < 0 || !name.includes("_1_")) return new Quaternion();
  const out = direction(`middle_1_${side}`, `middle_2_${side}`);
  const across = direction(`pinky_1_${side}`, `index_1_${side}`);
  const palm = out.cross(across).normalize();
  return new Quaternion().setFromAxisAngle(palm, SPREAD[nth] * DEGREES);
};

const fingerJoint = (helper: (typeof rig.helpers)[number]): FingerJoint | null =>
  "held" in helper
    ? {
        side: helper.name.endsWith("_l") ? "l" : "r",
        nth: FINGERS.indexOf(helper.name.split("_")[0]),
        straight: spreadOf(helper.name, FINGERS.indexOf(helper.name.split("_")[0])),
        loose: quaternion(helper.loose!),
        fist: quaternion(helper.fist!),
        held: helper.held!.map(quaternion),
        ball: quaternion(helper.ball!),
      }
    : null;

/** A finger joint around a handle that leans this much. */
const around = (held: readonly Quaternion[], lean: number, out: Quaternion): Quaternion => {
  const next = LEANS.findIndex((at) => at >= lean);
  if (next <= 0) return out.copy(held[next === 0 ? 0 : held.length - 1]);
  const share = (lean - LEANS[next - 1]) / (LEANS[next] - LEANS[next - 1]);
  return out.slerpQuaternions(held[next - 1], held[next], share);
};

/** One character's bones: the pose contract's, plus helpers for full joints and single fingers. */
export class CharacterRig {
  readonly skeleton: Skeleton;
  readonly root: Bone;
  private readonly bones = new Map<string, Bone>();
  private readonly helpers: Helper[];
  private readonly gone = new Matrix4();
  private readonly neck = new Vector3();

  constructor() {
    const parents = new Map<string, string | null>([
      ...BONES.map((name) => [name, REST.bones[name].parent] as const),
      ...rig.helpers.map((h) => [h.name, h.parent] as const),
    ]);
    for (const name of RIG_BONES) {
      const bone = new Bone();
      bone.name = name;
      this.bones.set(name, bone);
    }
    for (const [name, parent] of parents) {
      const at = position(name);
      const from = parent ? position(parent) : [0, 0, 0];
      const bone = this.bone(name);
      bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      if (parent) this.bone(parent).add(bone);
    }
    this.root = this.bone("pelvis");
    this.root.updateMatrixWorld(true);
    // Built while the bones are in the bind pose, so the inverse matrices are pure offsets.
    this.skeleton = new Skeleton(RIG_BONES.map((name) => this.bone(name)));
    this.helpers = rig.helpers.map((h) => ({
      bone: this.bone(h.name),
      driver: this.bone(h.driver),
      mode: h.mode,
      share: h.share,
      axis: limbAxis(h.driver),
      finger: fingerJoint(h),
    }));
    for (const h of rig.helpers) if ("scale" in h) this.bone(h.name).scale.setScalar(h.scale!);
  }

  bone(name: string): Bone {
    const bone = this.bones.get(name);
    if (!bone) throw new Error(`Unknown bone ${name}`);
    return bone;
  }

  /**
   * Shrinks the head, and whatever is worn on it, to nothing inside the neck for the picture being
   * drawn. The next one starts from the bones again.
   */
  tuckHead(): void {
    const { boneMatrices, boneTexture } = this.skeleton;
    if (!boneMatrices) return;
    const at = RIG_BONES.indexOf("head") * 16;
    // Body and clothes share these bones, and one of them came first.
    if (boneMatrices[at] === 0 && boneMatrices[at + 1] === 0 && boneMatrices[at + 2] === 0) return;
    const m = this.gone.fromArray(boneMatrices, at);
    // Where the joint is now, which is where every point of the head goes.
    const joint = this.neck.fromArray(position("head") as number[]).applyMatrix4(m);
    this.gone.makeScale(0, 0, 0).setPosition(joint).toArray(boneMatrices, at);
    if (boneTexture) boneTexture.needsUpdate = true;
  }

  apply(pose: SolvedPose): void {
    this.root.position.fromArray(pose.pelvisPosition as unknown as number[]);
    for (const name of BONES) {
      this.bone(name).quaternion.fromArray(pose.rotations[name] as Quat as unknown as number[]);
    }
    for (const { bone, driver, mode, share, axis, finger } of this.helpers) {
      const q = driver.quaternion;
      if (finger) {
        const angle = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
        const grip = Math.min(1, angle / FULL_GRIP[driver.name.slice(0, -2)]);
        if (grip < LOOSE) bone.quaternion.identity().slerp(finger.loose, grip / LOOSE);
        else
          bone.quaternion.slerpQuaternions(finger.loose, finger.fist, (grip - LOOSE) / (1 - LOOSE));
        const out = pose.fingers?.[finger.side === "l" ? 0 : 1][finger.nth] ?? 0;
        if (out > 0) bone.quaternion.slerp(finger.straight, out * STRAIGHT);
      } else if (mode === "swing") {
        // Leave the limb's own roll out, or hips and shoulders wring like a towel.
        twistAbout(q, axis, twist).invert();
        bone.quaternion.copy(q).multiply(twist);
        bone.quaternion.slerp(IDENTITY, 1 - share);
      } else if (mode === "twist") {
        twistAbout(q, axis, twist);
        bone.quaternion.identity().slerp(twist, share);
      } else {
        bone.quaternion.identity().slerp(q, share);
      }
    }
  }

  /** Closes a hand around a handle. Call after `apply`, which leaves the fingers as if empty. */
  hold(side: "l" | "r", { lean, share, open }: Hold): void {
    if (share <= 0 && open <= 0) return;
    for (const { bone, finger } of this.helpers) {
      if (finger?.side !== side) continue;
      bone.quaternion
        .slerp(IDENTITY, open * WIDE)
        .slerp(around(finger.held, lean, holding), Math.min(1, share));
    }
  }

  /** Lays a hand's fingers on a ball. Call after `apply`. */
  holdBall(side: "l" | "r", share: number): void {
    if (share <= 0) return;
    for (const { bone, finger } of this.helpers)
      if (finger?.side === side) bone.quaternion.slerp(finger.ball, Math.min(1, share));
  }

  dispose(): void {
    this.skeleton.dispose();
  }
}
