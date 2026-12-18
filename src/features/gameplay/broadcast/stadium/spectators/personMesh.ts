import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute } from "three";

import { type FanStyle, Joint, Tint } from "./fan";
import { fanUV } from "./personTexture";

export type Point = [number, number, number];
/** Along the section axis, horizontal and depth radii, centre offsets, then occlusion. */
export type Ring = [number, number, number, number?, number?, number?];

type JointIndex = (typeof Joint)[keyof typeof Joint];
type TintIndex = (typeof Tint)[keyof typeof Tint];

interface Surface {
  axis?: "z";
  color?: number;
  open?: boolean | "bottom";
  /** A second joint and its influence along a flexible section. */
  blend?: (height: number) => [JointIndex, number];
  shape?: (p: Point, a: number, row: number, color: Color) => void;
}

const tau = Math.PI * 2;

/** Each prototype owns a single indexed surface. Instance palette colours
 * multiply the linear vertex albedo. Rigid accessories use zero weight. */
export function personMesh(style: FanStyle, detailed: boolean) {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const joints: number[] = [];
  const blends: number[] = [];
  const tints: number[] = [];
  const indices: number[] = [];
  const paint = new Color();

  function vertex(p: Point, joint: JointIndex, tint: TintIndex, other = joint, weight = 0) {
    positions.push(...p);
    uvs.push(...fanUV(style, p, joint, tint));
    colors.push(...paint.toArray().map((n) => Math.round(Math.min(1, Math.max(0, n)) * 255)));
    tints.push(tint);
    blends.push(other, Math.round(weight * 255));
    return joints.push(joint) - 1;
  }

  /** Loft transverse sections of the body, limb, garment, or prop.
   * Trailing and leading rings can be left open beneath overlapping cloth. */
  function loft(
    joint: JointIndex,
    tint: TintIndex,
    segments: number,
    profile: Ring[],
    surface: Surface = {},
  ) {
    const limb = joint >= Joint.LeftArm && joint <= Joint.RightFoot;
    const sides = detailed ? segments : Math.min(segments, limb ? 4 : 6);
    const rows =
      !detailed && limb && !surface.blend && profile.length === 4
        ? [profile[0], profile[2], profile[3]]
        : profile;
    const start = joints.length;
    const along = surface.axis === "z";
    for (const [k, [h, w, d, x = 0, z = 0, shade = 1]] of rows.entries()) {
      const [other, weight] = surface.blend?.(h) ?? [joint, 0];
      for (let i = 0; i < sides; i++) {
        const a = (tau * i) / sides;
        const across = x + w * Math.sin(a);
        const p: Point = along
          ? [across, z - d * Math.cos(a), h]
          : [across, h, z + d * Math.cos(a)];
        paint.setHex(surface.color ?? 0xffffff).multiplyScalar(shade);
        surface.shape?.(p, a, k, paint);
        const j =
          weight > 0.5
            ? vertex(p, other, tint, joint, 1 - weight)
            : vertex(p, joint, tint, other, weight);
        if (k === 0) continue;
        const n = i === sides - 1 ? j + 1 - sides : j + 1;
        indices.push(j - sides, n - sides, j, n - sides, n, j);
      }
    }
    if (surface.open !== true) {
      // A fan over each rim leaves a closed silhouette from high cameras.
      const end = start + (rows.length - 1) * sides;
      for (let i = 1; i < sides - 1; i++) {
        const palm = joint === Joint.LeftForearm || joint === Joint.RightForearm;
        if (surface.open !== "bottom" && (detailed || !limb || joint >= Joint.LeftFoot || palm))
          indices.push(start, start + i + 1, start + i);
        if (detailed || !limb || (!palm && joint <= Joint.RightForearm) || along)
          indices.push(end, end + i, end + i + 1);
      }
    }
  }

  function patch(joint: JointIndex, tint: TintIndex, points: Point[], color = 0xffffff) {
    const start = joints.length;
    paint.setHex(color);
    for (const p of points) vertex(p, joint, tint);
    for (let i = 1; i < points.length - 1; i++) indices.push(start, start + i, start + i + 1);
  }

  /** Two paired edges, used for fitted piping, visor curves and drawn strokes. */
  function ribbon(joint: JointIndex, tint: TintIndex, edges: [Point, Point][], color = 0xffffff) {
    paint.setHex(color);
    for (const [i, [a, b]] of edges.entries()) {
      const j = vertex(a, joint, tint);
      vertex(b, joint, tint);
      if (i > 0) indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
    }
  }

  function noise(channel: number) {
    let x = Math.imul(style.seed + channel * 7919, 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  function finish() {
    const geometry = new BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Uint8BufferAttribute(colors, 3, true));
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("fanJoint", new Uint8BufferAttribute(joints, 1));
    geometry.setAttribute("fanBlend", new Uint8BufferAttribute(blends, 2));
    geometry.setAttribute("fanTint", new Uint8BufferAttribute(tints, 1));
    geometry.computeVertexNormals();
    return geometry;
  }
  return { style, detailed, loft, patch, ribbon, noise, finish };
}

export type PersonMesh = ReturnType<typeof personMesh>;
