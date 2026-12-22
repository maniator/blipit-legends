import { solvePose } from "@feat/broadcast/motion";
import type { Physique } from "@feat/broadcast/motion/physique";
import { REST_SKELETON } from "@feat/broadcast/motion/skeleton";
import type { BodyPose } from "@feat/broadcast/motion/types";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Matrix4, Quaternion, Texture, TextureLoader, Vector3 } from "three";
import { vi } from "vitest";

import type { PartGeometry, PartSet } from "./assets";
import { loadCharacterAssets } from "./assets";
import { CharacterRig, MIRRORED_BONES, RIG_BONES } from "./rig";
import { applyShapes } from "./shape";

/**
 * Tells how deep someone's hands, forearms and glove are inside their own clothes, from the very
 * triangles that are drawn and by a method the game itself does not use.
 */

const FOLDER = path.resolve(__dirname, "../../../../../public/broadcast/characters");

export const loadParts = async (): Promise<PartSet> => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  const assets = await loadCharacterAssets({
    quality: "high",
    baseUrl: "/",
    faces: ["male-adult-01"],
  });
  return assets.levels.get("mid")!;
};

const ARM = /^(upperarm|elbow|lowerarm|forearm|hand|thumb|index|middle|ring|pinky|fingers)/;
const LOWER_ARM = /^(lowerarm|forearm)/;
/** In the crook of a bent elbow skin folds into itself; from here on, in the rest pose, it doesn't. */
const PAST_ELBOW = 0.43;

/** Which side a vertex's strongest bone is of, and whether it is one of those asked for. */
export const mainBone = (part: PartGeometry, i: number): string => {
  let best = 0;
  for (let k = 1; k < 4; k++)
    if (part.skinWeight[i * 4 + k] > part.skinWeight[i * 4 + best]) best = k;
  return RIG_BONES[part.skinIndex[i * 4 + best]];
};

const CORE = [
  ["pelvis", "spine_03"],
  ["spine_03", "neck_01"],
  ["thigh_l", "calf_l"],
  ["thigh_r", "calf_r"],
  ["calf_l", "foot_l"],
  ["calf_r", "foot_r"],
];

interface Shape {
  part: PartGeometry;
  position: Float32Array;
  mirrored: boolean;
}

export interface Inside {
  what: "hand" | "glove" | "forearm";
  side: "l" | "r";
  /** Metres. */
  depth: number;
  at?: number[];
}

export interface BatInside {
  what: "head" | "trunk" | "leg" | "forearm";
  /** Metres, and how far up the bat from the bottom hand. */
  depth: number;
  up: number;
}
/** Metres from the bottom hand's grip, and how thick a bat is there. */
const BAT_SHAPE = [
  [-0.07, 0.024], [-0.04, 0.013], [0.1, 0.012], [0.18, 0.013], [0.26, 0.015], [0.34, 0.019],
  [0.42, 0.024], [0.5, 0.029], [0.58, 0.032], [0.66, 0.033], [0.74, 0.032],
] as const; // prettier-ignore
/** A helmet, seen from the head joint, and the middle of a forearm in a sleeve. */
const SKULL = new Vector3(0, 0.12, 0.02);
const SKULL_RADIUS = 0.12;
const FOREARM_RADIUS = 0.04;

export interface Worn {
  glove: "none" | "field" | "mitt";
  throws: "L" | "R";
  /** How far the throwing hand is closed on a ball. */
  onBall?: number;
}

export class BodyCheck {
  private readonly rig = new CharacterRig();
  private readonly shaped = new Map<string, Float32Array>();
  private readonly rest: Matrix4[];
  private readonly moves: Matrix4[];

  constructor(private readonly parts: PartSet) {
    this.rest = this.rig.skeleton.boneInverses;
    this.moves = RIG_BONES.map(() => new Matrix4());
  }

  private shape(name: string, { heavy, lean, power }: Physique, mirrored = false): Shape {
    const part = this.parts.get(name)!;
    const key = `${name}:${heavy}:${lean}:${power}`;
    let position = this.shaped.get(key);
    if (!position) {
      position = applyShapes(part, { heavy, lean, power }).position;
      this.shaped.set(key, position);
    }
    return { part, position, mirrored };
  }

  private skin({ part, position, mirrored }: Shape, wanted?: (i: number) => boolean): Vector3[] {
    const [from, moved] = [new Vector3(), new Vector3()];
    return Array.from({ length: part.count }, (_, i) => {
      const out = new Vector3();
      if (wanted && !wanted(i)) return out;
      from.fromArray(position, i * 3);
      if (mirrored) from.x *= -1;
      let total = 0;
      for (let k = 0; k < 4; k++) {
        const weight = part.skinWeight[i * 4 + k];
        if (!weight) continue;
        const bone = part.skinIndex[i * 4 + k];
        total += weight;
        out.addScaledVector(
          moved.copy(from).applyMatrix4(this.moves[mirrored ? MIRRORED_BONES[bone] : bone]),
          weight,
        );
      }
      return out.divideScalar(total || 1);
    });
  }

  private jointAt(name: string): Vector3 {
    return new Vector3().setFromMatrixPosition(this.rig.bone(name).matrixWorld);
  }

  /** Puts the bones where the pose has them, and gives the triangles of the trunk and the legs. */
  private body(
    pose: BodyPose,
    physique: Physique,
    { throws, onBall = 0 }: { throws: "L" | "R"; onBall?: number } = { throws: "R" },
  ): Float64Array {
    this.rig.apply(solvePose(pose, REST_SKELETON));
    this.rig.holdBall(throws === "R" ? "r" : "l", onBall);
    this.rig.root.updateMatrixWorld(true);
    RIG_BONES.forEach((name, i) =>
      this.moves[i].multiplyMatrices(this.rig.bone(name).matrixWorld, this.rest[i]),
    );
    const triangles: Vector3[][] = [];
    for (const name of ["jersey", "pants"]) {
      const shape = this.shape(name, physique);
      const { index } = shape.part;
      const points = this.skin(shape);
      for (let t = 0; t < index.length; t += 3) {
        const corners = [index[t], index[t + 1], index[t + 2]];
        // Sleeves and the hem that is tucked into the trousers are not what a hand meets.
        if (corners.some((i) => ARM.test(mainBone(shape.part, i)))) continue;
        triangles.push(corners.map((i) => points[i]));
      }
    }
    return Float64Array.from(triangles.flatMap((t) => t.flatMap((v) => v.toArray())));
  }

  /**
   * How deep a bat is inside its owner's clothes, head and forearms. `from` and `along` give the
   * middle of the bottom hand's grip and the way the bat is really drawn, in the body's own frame.
   */
  bat(
    pose: BodyPose,
    physique: Physique,
    { from, along }: { from: Vector3; along: Vector3 },
  ): BatInside[] {
    const soup = this.body(pose, physique);
    const joints = CORE.map((names) => names.map((name) => this.jointAt(name)));
    const head = this.jointAt("head").add(
      SKULL.clone().applyQuaternion(this.rig.bone("head").getWorldQuaternion(new Quaternion())),
    );
    const found: BatInside[] = [];
    const add = (what: BatInside["what"], depth: number, up: number) => {
      const known = found.find((f) => f.what === what);
      if (depth > (known?.depth ?? 0)) {
        if (known) Object.assign(known, { depth, up });
        else found.push({ what, depth, up });
      }
    };
    const aside = new Vector3(0.3, 0.5, 0.8).cross(along).normalize();
    for (const [up, radius] of BAT_SHAPE) {
      const middle = from.clone().addScaledVector(along, up);
      add("head", SKULL_RADIUS + radius - middle.distanceTo(head), up);
      // Closer to the hands than this the forearm belongs beside the bat.
      if (up > 0.2)
        for (const side of ["l", "r"])
          add(
            "forearm",
            FOREARM_RADIUS +
              radius -
              toEdge(middle, this.jointAt(`lowerarm_${side}`), this.jointAt(`hand_${side}`)),
            up,
          );
      if (!joints.some(([a, b]) => toEdge(middle, a, b) < THICKEST)) continue;
      for (let i = 0; i < 6; i++) {
        const point = aside
          .clone()
          .applyAxisAngle(along, (i * Math.PI) / 3)
          .multiplyScalar(radius)
          .add(middle);
        const depth = depthInside(point, soup);
        if (depth > 0) add(point.y > this.jointAt("pelvis").y ? "trunk" : "leg", depth, up);
      }
    }
    return found;
  }

  /** The deepest point of each hand, glove and forearm that is inside the trunk or a leg. */
  look(pose: BodyPose, physique: Physique, { glove, throws, onBall }: Worn): Inside[] {
    const soup = this.body(pose, physique, { throws, onBall });
    const joints = CORE.map((names) => names.map((name) => this.jointAt(name)));
    const near = (point: Vector3) =>
      joints.some(([from, to]) => toEdge(point, from, to) < THICKEST);
    const found: Inside[] = [];
    for (const side of ["l", "r"] as const) {
      const gloved = glove !== "none" && (side === "l") === (throws === "R");
      const mirrored = side === "r";
      const [name, what] = gloved
        ? [glove === "mitt" ? "mitt" : "glove", "glove" as const]
        : ["hand", "hand" as const];
      const arm = this.shape("arm", physique, mirrored);
      const lower = (i: number) =>
        LOWER_ARM.test(mainBone(arm.part, i)) && arm.part.position[i * 3] > PAST_ELBOW;
      // One vertex in four is still one every centimetre or two.
      const few = (i: number) => i % 4 === 0;
      const bits = [
        {
          what,
          points: this.skin(this.shape(name, physique, mirrored), few).filter((_, i) => few(i)),
        },
        { what: "forearm" as const, points: this.skin(arm, lower).filter((_, i) => lower(i)) },
      ];
      for (const { what, points } of bits) {
        const depths = points.map((point) => (near(point) ? depthInside(point, soup) : 0));
        const depth = Math.max(...depths);
        const at = points[depths.indexOf(depth)].toArray();
        if (depth > 0) found.push({ what, side, depth, at });
      }
    }
    return found;
  }
}

/** Signed solid angle of all triangles as seen from the point: about 4π inside, 0 outside. */
const windsRound = (soup: Float64Array, x: number, y: number, z: number): boolean => {
  let angle = 0;
  for (let i = 0; i < soup.length; i += 9) {
    const [ax, ay, az] = [soup[i] - x, soup[i + 1] - y, soup[i + 2] - z];
    const [bx, by, bz] = [soup[i + 3] - x, soup[i + 4] - y, soup[i + 5] - z];
    const [cx, cy, cz] = [soup[i + 6] - x, soup[i + 7] - y, soup[i + 8] - z];
    const la = Math.sqrt(ax * ax + ay * ay + az * az);
    const lb = Math.sqrt(bx * bx + by * by + bz * bz);
    const lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
    const volume = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    const under =
      la * lb * lc +
      (ax * bx + ay * by + az * bz) * lc +
      (bx * cx + by * cy + bz * cz) * la +
      (cx * ax + cy * ay + cz * az) * lb;
    angle += 2 * Math.atan2(volume, under);
  }
  return angle > 2 * Math.PI;
};

const [ab, ac, ap, normal, spare] = Array.from({ length: 5 }, () => new Vector3());
const [p, q, r] = [new Vector3(), new Vector3(), new Vector3()];
const toEdge = (point: Vector3, from: Vector3, to: Vector3): number => {
  ab.copy(to).sub(from);
  ap.copy(point).sub(from);
  const k = Math.min(1, Math.max(0, ap.dot(ab) / (ab.lengthSq() || 1)));
  return ap.addScaledVector(ab, -k).length();
};
const toTriangle = (point: Vector3): number => {
  ab.copy(q).sub(p);
  ac.copy(r).sub(p);
  normal.crossVectors(ab, ac);
  const size = normal.lengthSq();
  if (size > 1e-14) {
    ap.copy(point).sub(p);
    const v = spare.crossVectors(ap, ac).dot(normal) / size;
    const w = spare.crossVectors(ab, ap).dot(normal) / size;
    if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(ap.dot(normal)) / Math.sqrt(size);
  }
  return Math.min(toEdge(point, p, q), toEdge(point, q, r), toEdge(point, r, p));
};

const depthInside = (point: Vector3, soup: Float64Array): number => {
  if (!windsRound(soup, point.x, point.y, point.z)) return 0;
  let nearest = Infinity;
  for (let i = 0; i < soup.length; i += 9) {
    p.fromArray(soup, i);
    q.fromArray(soup, i + 3);
    r.fromArray(soup, i + 6);
    nearest = Math.min(nearest, toTriangle(point));
  }
  return nearest;
};

/** Farther than this from every bone of the trunk and legs, a point cannot be inside. */
const THICKEST = 0.24;
