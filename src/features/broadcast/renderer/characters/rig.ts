import skeletonRest from "@feat/broadcast/motion/skeletonRest.json";
import {
  type BoneName,
  BONES,
  type Quat,
  type SkeletonRest,
  type SolvedPose,
} from "@feat/broadcast/motion/types";
import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from "three";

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

/** Direction from a joint to the next one along the limb, in the bind pose. */
const limbAxis = (driver: string): Vector3 => {
  const side = driver.slice(-2);
  const next: Record<string, string> = { thigh: "calf", upperarm: "lowerarm" };
  const stem = driver.slice(0, -2);
  const [from, to] =
    stem === "hand" ? [`lowerarm${side}`, driver] : [driver, `${next[stem] ?? stem}${side}`];
  const a = position(from);
  const b = position(to);
  return new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
};

const IDENTITY = new Quaternion();
const twist = new Quaternion();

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
  /** Where a finger joint ends up around a bat handle. */
  closed: Quaternion | null;
}

const DEGREES = Math.PI / 180;
/** How far the pose turns the knuckles and the thumb when a hand is closed on a handle. */
const FULL_GRIP: Record<string, number> = { fingers: 80 * DEGREES, thumb: 30 * DEGREES };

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
      closed: "closed" in h ? new Quaternion().fromArray(h.closed as number[]) : null,
    }));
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
    for (const { bone, driver, mode, share, axis, closed } of this.helpers) {
      const q = driver.quaternion;
      if (closed) {
        const angle = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
        const grip = Math.min(1, angle / FULL_GRIP[driver.name.slice(0, -2)]);
        bone.quaternion.identity().slerp(closed, grip);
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

  dispose(): void {
    this.skeleton.dispose();
  }
}
