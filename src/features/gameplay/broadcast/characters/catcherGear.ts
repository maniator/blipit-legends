import {
  Float32BufferAttribute,
  MathUtils,
  Object3D,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from "three";

import { panels } from "./panels";

const padding = 0x1e2835;
const trim = 0x525f69;
const edge = 0x0f161c;

/** Pad positions are authored from the upper chest in the v1 bind pose.
 * Blend the same three spine joints as the jersey so the lower apron
 * stays against the ribcage when the shoulders turn for a throw. */
function chestProtector(uniform: SkinnedMesh) {
  const { panel, binding, finish } = panels();
  function chest(u: number, v: number) {
    const side = 2 * u - 1;
    const width = 0.134 + 0.03 * (1 - MathUtils.smoothstep(v, 0.03, 0.37));
    const y = 0.143 + 0.024 * side * side - 0.39 * v;
    const shoulder = MathUtils.smoothstep(y, 0, 0.172);
    const ribs = Math.sin(v * Math.PI * 8) ** 2;
    const edgeDrop = 0.035 * side ** 4 * (1 - 0.76 * shoulder);
    return new Vector3(side * width, y, 0.234 - 0.067 * shoulder - edgeDrop + 0.009 * ribs);
  }
  panel({
    rows: 32,
    cols: 16,
    point: chest,
    color(u, v) {
      if (v === 0 || v === 1 || u === 0 || u === 1) return edge;
      if ((v * 8) % 1 === 0) return 0x131c28;
      if (Math.abs(u - 0.5) < 0.18) return 0x35424f;
      return padding;
    },
  });
  for (const u of [0, 1]) {
    binding({ path: (t) => chest(u, t), radius: 0.006, steps: 24, color: edge });
    binding({ path: (t) => chest(t, u), radius: 0.005, steps: 16, color: trim });
    // A shoulder strap leaves the top pad and rolls over the clavicle.
    const sign = u === 0 ? -1 : 1;
    panel({
      rows: 10,
      cols: 4,
      color: padding,
      point(a, v) {
        const start = chest(u - sign * (0.1 + 0.11 * a), 0);
        return new Vector3(
          start.x + sign * 0.01 * v,
          start.y + 0.06 * Math.sin(v * Math.PI) - 0.038 * v,
          start.z - 0.152 * v,
        );
      },
    });
  }
  const { geometry, material } = finish(0.84);
  const { skeleton } = uniform;
  const upper = skeleton.bones.findIndex((b) => b.name === "upperChest");
  const mid = skeleton.bones.findIndex((b) => b.name === "chest");
  const low = skeleton.bones.findIndex((b) => b.name === "spine");
  const indices: number[] = [];
  const weights: number[] = [];
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const shoulders =
      0.25 * MathUtils.smoothstep(y, -0.08, 0) + 0.63 * MathUtils.smoothstep(y, 0.025, 0.17);
    const waist = 0.8 * MathUtils.smoothstep(-y, 0, 0.27) ** 2;
    indices.push(upper, mid, low, 0);
    weights.push(shoulders, 1 - shoulders - waist, waist, 0);
  }
  geometry.applyMatrix4(skeleton.boneInverses[upper].clone().invert());
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  const guard = new SkinnedMesh(geometry, material);
  guard.bind(skeleton, uniform.bindMatrix);
  guard.boundingSphere = uniform.boundingSphere?.clone() ?? null;
  guard.name = "chestProtector";
  return guard;
}

function shinGuard(side: number) {
  const { panel, binding, finish } = panels();
  function shin(u: number, v: number) {
    const a = (u - 0.5) * 2.92;
    const knee = 1 - MathUtils.smoothstep(v, 0.15, 0.32);
    const width = 0.079 - 0.009 * v;
    const ridge = Math.cos(a) ** 12 * 0.009;
    return new Vector3(
      (0.003 + 0.04 * v) * side + width * Math.sin(a),
      0.061 - 0.431 * v - 0.062 * Math.sin(a) ** 2 * knee,
      (0.076 + 0.014 * knee + ridge - 0.062 * (1 - MathUtils.smoothstep(v, 0, 0.11))) * Math.cos(a),
    );
  }
  panel({
    rows: 18,
    cols: 16,
    point: shin,
    color(u, v) {
      if (v < 0.18) return 0x374552;
      if (v < 0.24 || v > 0.91) return edge;
      return Math.abs(u - 0.5) < 0.08 ? trim : padding;
    },
  });
  for (const v of [0, 0.222, 1])
    binding({ path: (t) => shin(t, v), radius: 0.004, steps: 12, color: trim });
  for (const v of [0.36, 0.83]) {
    panel({
      rows: 1,
      cols: 16,
      color: edge,
      point(u, w) {
        const a = (u - 0.5) * Math.PI * 2;
        return new Vector3(
          (0.003 + 0.04 * v) * side + (0.077 - 0.014 * v) * Math.sin(a),
          0.061 - 0.431 * v + 0.029 * (w - 0.5),
          -0.017 + 0.086 * Math.cos(a),
        );
      },
    });
  }
  const guard = finish(0.56);
  guard.name = "shinGuard";
  return guard;
}

/** Horizontal rails above and below the eyes leave the sightline open.
 * The side uprights connect every rail to the temple and jaw padding. */
function faceGuard() {
  const { binding, finish } = panels();
  function cage(u: number, v: number) {
    const a = (u - 0.5) * Math.PI;
    return new Vector3(
      Math.sin(a) * (0.096 - 0.005 * v),
      0.061 - 0.139 * v,
      0.038 + Math.cos(a) * (0.117 + 0.01 * Math.sin(v * Math.PI)),
    );
  }
  for (const v of [0, 0.35, 0.56, 0.78, 1])
    binding({ path: (t) => cage(t, v), radius: 0.0035, steps: 18, color: trim });
  for (const side of [0, 1]) {
    const s = side === 0 ? 1 : -1;
    binding({ path: (t) => cage(side, t), radius: 0.007, steps: 6, color: edge });
    binding({ path: (t) => cage(side + 0.218 * s, t), radius: 0.0038, steps: 8, color: trim });
    binding({
      path: (t) => cage(side + 0.425 * s, 0.35 + 0.65 * t),
      radius: 0.003,
      steps: 6,
      color: trim,
    });
    binding({
      path: (t) => cage(side, 0.17).lerp(new Vector3(-s * 0.071, 0.085, 0.054), t),
      radius: 0.009,
      steps: 5,
      color: edge,
    });
  }
  binding({ path: (t) => cage(0.25 + 0.5 * t, 1), radius: 0.012, steps: 12, color: padding });
  const mask = finish(0.43);
  mask.material.metalness = 0.31;
  mask.name = "faceGuard";
  return mask;
}

export function catcherGear(actor: Object3D, umpire: boolean) {
  const added: Object3D[] = [];
  const head = actor.getObjectByName("head")!;
  const mask = faceGuard();
  head.add(mask);
  added.push(mask);
  if (!umpire) {
    const uniform = actor.getObjectByName("Uniform") as SkinnedMesh;
    const vest = chestProtector(uniform);
    uniform.parent!.add(vest);
    added.push(vest);
    for (const side of ["left", "right"]) {
      const shin = actor.getObjectByName(side + "Shin")!;
      const guard = shinGuard(side === "left" ? 1 : -1);
      shin.add(guard);
      added.push(guard);
    }
  }
  return added;
}
