import { Matrix4, Vector3 } from "three";

import REST from "../../motion/skeletonRest.json";
import type { PartGeometry } from "./assets";
import { applyShapes } from "./shape";

/**
 * The league's mark, sewn on everybody's right sleeve and the back of every hat, and the team's own
 * logo on the left sleeve and the front of caps and batting helmets. Each is projected straight
 * onto the bind pose, so a helmet or glove that is modeled for the other side and reflected can
 * never turn it around.
 */
export interface Placement {
  /** The whole tile, in metres; the drawing leaves a small margin. */
  size: number;
  center: Vector3;
  /** Away from the body, and toward the top of the drawing. */
  out: Vector3;
  up: Vector3;
  /** Cloth nearer to the inside of the body than this, in metres from the center, stays plain. */
  depth: number;
  /** Fractions of the texture: x, y (from the top), width, height. */
  at: readonly [number, number, number, number];
}

const SHOULDER = new Vector3().fromArray(REST.bones.upperarm_r.position);
const ARM = new Vector3().fromArray(REST.bones.lowerarm_r.position).sub(SHOULDER);
/** Share of the way from the shoulder to the elbow. */
const ON_ARM = 0.42;
const UP_ARM = ARM.clone().negate().normalize();
/** The side of the arm that faces away from the body once it hangs down. */
const OFF_ARM = new Vector3(0, 0, 1).cross(UP_ARM).normalize();

const onHat = (y: number, z: number, slope: number) => {
  const out = new Vector3(0, slope, -1).normalize();
  return { center: new Vector3(0, y, z), out, up: new Vector3(1, 0, 0).cross(out) };
};
const SMALL = [2 / 3, 0, 1 / 3, 0.5] as const;

const mirrored = ({ x, y, z }: Vector3) => new Vector3(-x, y, z);
const onFront = (y: number, z: number, slope: number) => {
  const out = new Vector3(0, slope, 1).normalize();
  return { center: new Vector3(0, y, z), out, up: out.clone().cross(new Vector3(1, 0, 0)) };
};
/** Where the drawings are on a team's own texture; see teamMarks.ts. */
export const TEAM_TILES = {
  mascot: [0, 0, 1 / 3, 1],
  letter: [1 / 3, 0, 1 / 3, 1],
  chest: [2 / 3, 0, 1 / 3, 1],
} as const;

/** By the number that a vertex carries, less one. Hats grow by a twentieth with the head. */
export const PLACEMENTS: readonly Placement[] = [
  {
    size: 0.081,
    center: SHOULDER.clone().addScaledVector(ARM, ON_ARM),
    out: OFF_ARM,
    up: UP_ARM,
    depth: -0.015,
    at: [0, 0, 2 / 3, 1],
  },
  { size: 0.031, ...onHat(1.7495, -0.056, 0.05), depth: -0.03, at: SMALL },
  { size: 0.043, ...onHat(1.752, -0.081, 0), depth: -0.03, at: SMALL },
  { size: 0.04, ...onHat(1.752, -0.0625, 0.05), depth: -0.03, at: SMALL },
  {
    size: 0.088,
    center: mirrored(SHOULDER.clone().addScaledVector(ARM, ON_ARM)),
    out: mirrored(OFF_ARM),
    up: mirrored(UP_ARM),
    depth: -0.015,
    at: TEAM_TILES.mascot,
  },
  { size: 0.064, ...onFront(1.806, 0.13, 0.35), depth: -0.05, at: TEAM_TILES.letter },
  { size: 0.064, ...onFront(1.81, 0.14, 0.35), depth: -0.05, at: TEAM_TILES.letter },
];
/** Placements from this one on show the team's logo; those before it, the league's mark. */
export const FIRST_OF_TEAM = 4;

const WEARS: Readonly<Record<string, number>> = {
  jersey: 1,
  cap: 2,
  helmet: 3,
  catcher_helmet: 4,
};
/** The same for the team's logo. */
const WEARS_TEAM: Readonly<Record<string, number>> = { jersey: 5, cap: 6, helmet: 7 };
const SHELL: ReadonlySet<string> = new Set(["cap", "helmet"]);

/** Which placement a vertex may show, or 0. Hats only take one on the outside of front and back. */
export const markAt = (part: string, zone: string, normalZ: number, x: number): number => {
  if (part === "jersey") return x > 0 ? WEARS_TEAM.jersey : WEARS.jersey;
  if (!SHELL.has(zone)) return 0;
  if (normalZ > 0.15) return WEARS_TEAM[part] ?? 0;
  return normalZ > -0.3 ? 0 : (WEARS[part] ?? 0);
};

/**
 * Takes a bind-pose position to the drawing: right and up (−0.5 … 0.5), and metres outward.
 * `wide` and `high` say how much the cloth is stretched on whoever wears it.
 */
const frame = ({ size, center, out, up }: Placement, wide = 1, high = 1): Matrix4 => {
  const x = up
    .clone()
    .cross(out)
    .multiplyScalar(wide / size);
  const y = up.clone().multiplyScalar(high / size);
  return new Matrix4().set(
    ...[...x.toArray(), -x.dot(center)],
    ...[...y.toArray(), -y.dot(center)],
    ...[...out.toArray(), -out.dot(center)],
    ...[0, 0, 0, 1],
  );
};
export const MARK_FRAMES: readonly Matrix4[] = PLACEMENTS.map((placement) => frame(placement));

const SLEEVES = [0, FIRST_OF_TEAM];
/** Each triangle is looked at in this many steps along its sides: a few large ones make a sleeve. */
const STEPS = 6;

const fitSleeve = (
  k: number,
  jersey: PartGeometry,
  position: Float32Array,
  scale: number,
): Matrix4 => {
  const sleeve = PLACEMENTS[k];
  const right = sleeve.up.clone().cross(sleeve.out);
  const spots: { x: number; y: number; right: number; up: number; area: number }[] = [];
  const corner = (v: number) => {
    const worn = new Vector3().fromArray(position, v * 3);
    const on = new Vector3().fromArray(jersey.position, v * 3).applyMatrix4(MARK_FRAMES[k]);
    return { on, worn };
  };
  for (let t = 0; t < jersey.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((n) => corner(jersey.index[t + n]));
    const beyond = (axis: "x" | "y") =>
      Math.min(a.on[axis], b.on[axis], c.on[axis]) > 0.5 ||
      Math.max(a.on[axis], b.on[axis], c.on[axis]) < -0.5;
    if (beyond("x") || beyond("y")) continue;
    const area = b.on.clone().sub(a.on).cross(c.on.clone().sub(a.on)).length();
    for (let i = 0; i <= STEPS; i++)
      for (let j = 0; j <= STEPS - i; j++) {
        const between = (from: "on" | "worn") =>
          a[from]
            .clone()
            .multiplyScalar(1 - (i + j) / STEPS)
            .addScaledVector(b[from], i / STEPS)
            .addScaledVector(c[from], j / STEPS);
        const { x, y, z } = between("on");
        if (Math.max(Math.abs(x), Math.abs(y)) > 0.5 || z < sleeve.depth) continue;
        const worn = between("worn");
        spots.push({ x, y, right: worn.dot(right), up: worn.dot(sleeve.up), area });
      }
  }
  const total = spots.reduce((sum, { area }) => sum + area, 0);
  const stretch = (axis: "x" | "y", along: "right" | "up") => {
    const middle = spots.reduce((sum, spot) => sum + spot[axis] * spot.area, 0) / total;
    let [together, spread] = [0, 0];
    for (const spot of spots) {
      together += (spot[axis] - middle) * spot[along] * spot.area;
      spread += (spot[axis] - middle) ** 2 * spot.area;
    }
    return (together / spread / sleeve.size) * scale;
  };
  return frame(sleeve, stretch("x", "right"), stretch("y", "up"));
};

/**
 * Patches come in one size, however big the arm. A jersey is stretched to fit its wearer, by up to
 * half around a strong arm, so the drawings on the sleeves shrink by as much.
 */
export const fitMarks = (
  jersey: PartGeometry | undefined,
  shapes: Readonly<Record<string, number>>,
  scale: number,
): readonly Matrix4[] => {
  if (!jersey) return MARK_FRAMES;
  const { position } = applyShapes(jersey, shapes);
  return PLACEMENTS.map((placement, k) =>
    SLEEVES.includes(k) ? fitSleeve(k, jersey, position, scale) : MARK_FRAMES[k],
  );
};
