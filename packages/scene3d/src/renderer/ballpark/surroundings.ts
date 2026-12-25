import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type Camera,
  CanvasTexture,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  type Texture,
  Vector3,
} from "three";

import type { ParkDesign } from "./design";
import { createLandmark, LANDMARK_AT, LANDMARK_CLEARING } from "./landmarks";
import { BATTERS_EYE, fenceAt, HOME_PLATE_U, offsetPoint, WALL_LENGTH } from "./layout";
import type { MeshBuilder, Point } from "./meshBuilder";
import { FACADES, type Photos } from "./photos";
import type { Atmosphere } from "./sky";
import { rowPath } from "./stands";
import { between, pick } from "./variety";

/** Batter's eye, light towers, trees, hills and the city beyond. */

export interface Surroundings {
  group: Group;
  setTrees(shown: boolean): void;
  update(camera: Camera): void;
  dispose(): void;
}

const batterEye = (painted: MeshBuilder, masonry: MeshBuilder): void => {
  const from = fenceAt(-BATTERS_EYE.half);
  const to = fenceAt(BATTERS_EYE.half);
  const path = (out: number, y: number): Point[] => {
    // The centre of the fence is where the wall line starts and ends.
    const left = rowPath(from, WALL_LENGTH, out, 3);
    const right = rowPath(0, to, out, 3).slice(1);
    return [...left, ...right].map(([x, z]) => [x, y, z]);
  };
  masonry.strip(path(0.34, 0.5), path(8, 2.2), "#3c5a2b");
  // Kept low where the pitching camera looks over it, and tall behind that camera.
  const { out, top } = BATTERS_EYE;
  painted.strip(path(out, 0), path(out, top), "#2b5a40");
  // Boards, so it reads as something built instead of a hole in the picture.
  for (let y = 2.9; y < top; y += 0.72)
    painted.strip(path(out - 0.03, y), path(out - 0.07, y + 0.09), "#1d422e");
  masonry.strip(path(8, 2.2), path(out, 2.6), "#33502a");
};

const towers = (metal: MeshBuilder, design: ParkDesign): { at: Point; aim: Point }[] => {
  const spots: [number, number, number][] = [
    [HOME_PLATE_U - 34, 38, 47],
    [HOME_PLATE_U + 34, 38, 47],
    [HOME_PLATE_U - 92, 37, 49],
    [HOME_PLATE_U + 92, 37, 49],
    [fenceAt(0.5), 33, 46],
    [fenceAt(-0.56), 33, 46],
  ];
  return spots.map(([u, out, height]) => {
    const [x, z] = offsetPoint(u, out);
    const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const; // prettier-ignore
    const leg = (i: number, y: number): Point => {
      const spread = 1.7 - (y / height) * 0.9;
      const [a, b] = legs[i % 4]!;
      return [x + a * spread, y, z + b * spread];
    };
    for (let i = 0; i < 4; i++) {
      metal.beam(leg(i, 0), leg(i, height), 0.28, design.steel);
      for (let y = 14; y < height - 5; y += 5.5) {
        metal.beam(leg(i, y), leg(i + 1, y + 5.5), 0.11, design.steel);
        metal.beam(leg(i, y), leg(i + 1, y), 0.11, design.steel);
      }
    }
    return { at: [x, height, z], aim: [0, 0, -45] };
  });
};

const lampBanks = (banks: { at: Point; aim: Point }[], metal: MeshBuilder, power: number) => {
  const columns = 9;
  const rows = 5;
  const lamp = new PlaneGeometry(0.85, 0.85);
  const off = new Color("#cfd4d6");
  const on = new Color("#fff9ec").multiplyScalar(1 + power * 5);
  const material = new MeshBasicMaterial({ color: off.lerp(on, power), fog: false });
  const lamps = new InstancedMesh(lamp, material, banks.length * columns * rows);
  const matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);
  let n = 0;
  for (const { at, aim } of banks) {
    const ahead = new Vector3(aim[0] - at[0], (aim[1] - at[1]) * 0.55, aim[2] - at[2]).normalize();
    const side = new Vector3().crossVectors(up, ahead).normalize();
    const rise = new Vector3().crossVectors(ahead, side);
    const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, rise, ahead));
    const place = (x: number, y: number, z: number): Vector3 =>
      new Vector3(...at)
        .addScaledVector(side, x)
        .addScaledVector(rise, y)
        .addScaledVector(ahead, z);
    for (let r = 0; r < rows; r++) {
      const y = (r - (rows - 1) / 2) * 1.05;
      const l = place(-columns * 0.55, y - 0.55, 0.1);
      const e = place(columns * 0.55, y - 0.55, 0.1);
      metal.beam([l.x, l.y, l.z], [e.x, e.y, e.z], 0.14, "#5d6466");
      for (let c = 0; c < columns; c++) {
        matrix.compose(place((c - (columns - 1) / 2) * 1.02, y, 0.3), turn, new Vector3(1, 1, 1));
        lamps.setMatrixAt(n++, matrix);
      }
    }
  }
  lamps.computeBoundingSphere();
  return lamps;
};

const glowTexture = (): CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (g) {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,250,235,1)");
    fade.addColorStop(0.18, "rgba(255,246,225,0.42)");
    fade.addColorStop(0.5, "rgba(230,235,255,0.09)");
    fade.addColorStop(1, "rgba(220,230,255,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
};

const halos = (banks: { at: Point }[], power: number) => {
  const geometry = new BufferGeometry();
  const at = new Float32Array(banks.flatMap((b) => [...b.at]));
  geometry.setAttribute("position", new BufferAttribute(at, 3));
  const map = glowTexture();
  const material = new PointsMaterial({
    map,
    size: 42,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.75 * power,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  return { points: new Points(geometry, material), map };
};

/** An angle anywhere around the park, though most fall beyond the outfield. */
const leaning = (t: number): number => Math.PI * (t * 2 - 1) * (0.45 + 0.55 * Math.abs(t * 2 - 1));

/** Buildings with photographed fronts, thicker and taller to one side of center field. */
const city = (design: ParkDesign, a: Atmosphere, facades: Texture, count: number): Mesh => {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const tints: number[] = [];
  const kinds: number[] = [];
  const index: number[] = [];
  const tint = new Color();
  for (let i = 0; i < count; i++) {
    const angle = leaning(pick(design.seed, i, 60));
    const r = between(480, 1150, pick(design.seed, i, 61));
    const downtown = Math.exp(-(((angle - 0.38) / 0.33) ** 2));
    const h =
      between(14, 34, pick(design.seed, i, 62)) +
      downtown * between(20, 130, pick(design.seed, i, 63) ** 2);
    const w = between(11, 26, pick(design.seed, i, 64));
    const d = between(11, 24, pick(design.seed, i, 65));
    const x = Math.sin(angle) * r;
    const z = -Math.cos(angle) * r;
    tint
      .set(["#fffaf2", "#fff0de", "#eef4ff", "#f6e6dc", "#fff6e6"][i % 5]!)
      .multiplyScalar(between(0.8, 1.35, pick(design.seed, i, 66)));
    const kind = Math.floor(pick(design.seed, i, 68) * FACADES.length);
    const sides: [number, number, number, number, number][] = [
      [-w, d, w, d, 0], [w, d, w, -d, 1], [w, -d, -w, -d, 2], [-w, -d, -w, d, 3],
    ]; // prettier-ignore
    for (const [ax, az, bx, bz, k] of sides) {
      const s = positions.length / 3;
      positions.push(x + ax, 0, z + az, x + bx, 0, z + bz, x + bx, h, z + bz, x + ax, h, z + az);
      const n = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]][k]!; // prettier-ignore
      const run = Math.hypot(bx - ax, bz - az) / 2.7;
      const shift = Math.floor(pick(design.seed, i, 67) * 60);
      uvs.push(shift, 0, shift + run, 0, shift + run, h / 3.3, shift, h / 3.3);
      for (let v = 0; v < 4; v++) {
        normals.push(...n);
        tints.push(tint.r, tint.g, tint.b);
        kinds.push(kind);
      }
      index.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(tints), 3));
  geometry.setAttribute("kind", new BufferAttribute(new Float32Array(kinds), 1));
  geometry.setIndex(index);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  // At night a building is its windows; the floodlights do not reach the walls.
  if (a.floodlights > 0.8) material.color.setScalar(0.3);
  material.defines = { ...material.defines, USE_UV: "" };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lit = { value: a.floodlights };
    shader.uniforms.facades = { value: facades };
    shader.uniforms.grid = {
      value: FACADES.map((f) => new Vector3(f.bays, f.floors, f.centre)),
    };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float kind;\nvarying float vKind;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKind = kind;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float lit;
        uniform mediump sampler2DArray facades;
        uniform vec3 grid[${FACADES.length}];
        varying float vKind;`,
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        int kind = int(vKind + 0.5);
        vec3 plan = grid[kind];
        vec3 front = texture(facades, vec3(vUv / plan.xy, float(kind))).rgb;
        diffuseColor.rgb *= front;
        vec2 bay = vUv + 0.5 - plan.z;
        vec2 cell = floor(bay), at = fract(bay);
        float soft = clamp(1.0 - max(fwidth(vUv.x), fwidth(vUv.y)) * 1.1, 0.0, 1.0);
        float pane = step(0.17, at.x) * step(at.x, 0.83) * step(0.2, at.y) * step(at.y, 0.8);
        float who = fract(sin(dot(cell, vec2(41.3, 289.1))) * 9173.7);
        pane = mix(0.4, pane, soft);`,
      )
      // Glass mirrors the sky.
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.9, 0.12, pane);")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        float awake = mix(0.35, step(0.62, who), soft);
        totalEmissiveRadiance += vec3(1.0, 0.76, 0.44) * pane * awake * lit * lit * (0.35 + 0.5 * who) * (0.6 + 2.0 * front.g);`,
      );
  };
  return new Mesh(geometry, material);
};

/** Nothing grows in front of what the park is named for: a tree there stands to one side of it. */
const besideLandmark = (angle: number, metres: number): number => {
  const free = LANDMARK_CLEARING / Math.min(metres, LANDMARK_AT.metres);
  const off = angle - LANDMARK_AT.angle;
  return Math.abs(off) < free
    ? LANDMARK_AT.angle + (off < 0 ? -1 : 1) * (free + Math.abs(off))
    : angle;
};

/** A crown made of several overlapping boughs, with a trunk's worth of gap beneath. */
const crown = (seed: number): BufferGeometry => {
  const at: number[] = [];
  const normals: number[] = [];
  const BOUGHS = 8;
  for (let i = 0; i < BOUGHS; i++) {
    const turn = i * 2.4;
    const rise = (i / (BOUGHS - 1)) * 1.5 - 0.6;
    const out = Math.sqrt(Math.max(0.05, 1 - (rise * 0.85) ** 2)) * 0.55;
    const size = 0.42 + pick(seed, i, 70) * 0.22;
    const middle = new Vector3(Math.sin(turn) * out, rise, Math.cos(turn) * out);
    const bough = new IcosahedronGeometry(size, 1).getAttribute("position");
    for (let v = 0; v < bough.count; v++) {
      const p = new Vector3().fromBufferAttribute(bough, v);
      // Half its own roundness, half the whole crown's, as light falls on foliage.
      const n = p.clone().divideScalar(size);
      p.add(middle);
      n.add(p).normalize();
      at.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  return geometry;
};

const trees = (
  design: ParkDesign,
  detail: Texture,
  count: number,
  night: boolean,
): InstancedMesh => {
  const geometry = crown(design.seed);
  const material = new MeshStandardMaterial({ roughness: 1 });
  // The floodlights point at the field and hardly reach what stands behind them.
  if (night) material.color.setScalar(0.13);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: detail };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLeaf;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLeaf = position + instanceMatrix[3].xyz * 0.13;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vLeaf;\nuniform sampler2D detailMap;",
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        float leaf = texture2D(detailMap, vLeaf.xy * 0.55).g * 0.5 + texture2D(detailMap, vLeaf.zy * 0.55 + 0.3).g * 0.5;
        float clump = texture2D(detailMap, vLeaf.xz * 0.21 + vLeaf.y * 0.17).b;
        // Edges break up into leaves instead of ending in a smooth outline.
        float edge = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        if (edge < 0.62 && leaf < 0.62 - edge * 0.62) discard;
        diffuseColor.rgb *= (0.05 + 1.9 * leaf * leaf) * (0.25 + 1.1 * clump);`,
      );
  };
  const mesh = new InstancedMesh(geometry, material, count);
  const matrix = new Matrix4();
  const color = new Color();
  for (let i = 0; i < count; i++) {
    const r = between(172, 330, pick(design.seed, i, 72) ** 1.4);
    const angle = besideLandmark(leaning(pick(design.seed, i, 71)), r);
    const s = between(3.6, 7.5, pick(design.seed, i, 73));
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), i * 2.4);
    matrix.compose(
      new Vector3(Math.sin(angle) * r, s * 0.95, -Math.cos(angle) * r),
      turn,
      new Vector3(s, s * 1.15, s),
    );
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(
      i,
      color.setHSL(
        between(0.22, 0.31, pick(design.seed, i, 74)),
        0.42,
        between(0.1, 0.19, pick(design.seed, i, 75)),
      ),
    );
  }
  mesh.computeBoundingSphere();
  return mesh;
};

export const createSurroundings = (
  design: ParkDesign,
  a: Atmosphere,
  detail: Texture,
  photos: Pick<Photos, "facades">,
  builders: { masonry: MeshBuilder; painted: MeshBuilder; metal: MeshBuilder },
  amount: number,
): Surroundings => {
  batterEye(builders.painted, builders.masonry);
  const night = a.floodlights > 0.8;
  const banks = towers(builders.metal, design);
  const lamps = lampBanks(banks, builders.metal, a.floodlights);
  const skyline = city(design, a, photos.facades, Math.round(130 * amount * design.city));
  const wood = trees(design, detail, Math.round(230 * amount * design.trees), night);
  const landmark = createLandmark(design, a);
  const land = new Mesh(
    // Farther than any camera sees, in pieces: two enormous triangles are clipped so coarsely that
    // from some angles they came out in front of the field.
    new PlaneGeometry(2400, 2400, 24, 24).rotateX(-Math.PI / 2).translate(0, -0.25, 0),
    new MeshStandardMaterial({
      color: night ? "#0a0b0a" : "#3f4636",
      roughness: 1,
      // So large and so close under the field that it could win over the grass from some seats.
      // Drawn right after the sky and leaving no depth, it can never cover anything.
      depthWrite: false,
    }),
  );
  land.name = "land";
  land.renderOrder = -9;
  const group = new Group();
  group.add(land, skyline, wood, lamps, landmark.group);
  const halo = a.floodlights > 0 ? halos(banks, a.floodlights) : null;
  if (halo) group.add(halo.points);
  return {
    group,
    /** Trees are most of what there is to draw out here, and hardly show in a small picture. */
    setTrees: (shown: boolean): void => {
      wood.visible = shown;
    },
    /** Points ignore the lens, so grow the glow by hand when a long lens fills the frame. */
    update: (camera: Camera): void => {
      if (!halo) return;
      (halo.points.material as PointsMaterial).size = 17 * camera.projectionMatrix.elements[5]!;
    },
    dispose: () => {
      for (const mesh of [land, skyline, wood, lamps, ...(halo ? [halo.points] : [])]) {
        mesh.geometry.dispose();
        (mesh.material as MeshStandardMaterial).dispose();
      }
      landmark.dispose();
      wood.dispose();
      lamps.dispose();
      halo?.map.dispose();
    },
  };
};
