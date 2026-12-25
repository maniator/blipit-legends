import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  Path,
  RedFormat,
  Shape,
  ShapeGeometry,
  type Texture,
  Vector3,
  Vector4,
} from "three";
import { DataUtils } from "three";

import { penDirt, penEnds, penSpotAt } from "../../field/bullpen";
import { BASES, RUBBER } from "../../field/geometry";
import { MOWINGS, type ParkDesign } from "./design";
import { GROUND_DECLARATIONS, groundHeight, MOUND_CENTRE_Z, MOUND_RADIUS } from "./groundShader";
import { BULLPEN, distanceToWall, offsetPoint, stops, WALL } from "./layout";
import { MeshBuilder, type Point } from "./meshBuilder";
import type { Photos } from "./photos";

/** `logos` is a row of two: what is painted on the grass on the third-base side, and on the first. */
export type GroundPictures = Pick<Photos, "grass" | "clay"> & { logos: Texture };

const RINGS = 14;
const SPOKES = 56;

/** Distance from the wall, in metres, for shading the warning track. */
const createWallMap = (): { texture: DataTexture; frame: Vector4 } => {
  const size = 160;
  const span = 190;
  const originX = -span / 2;
  const originZ = -span + 35;
  const data = new Uint16Array(size * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = originX + ((i + 0.5) / size) * span;
      const z = originZ + ((j + 0.5) / size) * span;
      data[j * size + i] = DataUtils.toHalfFloat(distanceToWall(x, z));
    }
  }
  const texture = new DataTexture(data, size, size, RedFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, frame: new Vector4(originX, originZ, 1 / span, 1 / span) };
};

const flatGeometry = (): BufferGeometry => {
  // Shapes live in x/y; y is -z here so the result faces up after the swap below.
  const outline = new Shape();
  WALL.forEach((w, i) => (i ? outline.lineTo(w.x, -w.z) : outline.moveTo(w.x, -w.z)));
  const hole = new Path();
  for (let i = SPOKES; i >= 0; i--) {
    const a = (i / SPOKES) * Math.PI * 2;
    const x = Math.cos(a) * MOUND_RADIUS;
    const y = -(MOUND_CENTRE_Z + Math.sin(a) * MOUND_RADIUS);
    if (i === SPOKES) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  outline.holes.push(hole);
  return new ShapeGeometry(outline).rotateX(-Math.PI / 2);
};

const moundGeometry = (): BufferGeometry => {
  const positions: number[] = [0, groundHeight(0, MOUND_CENTRE_Z), MOUND_CENTRE_Z];
  const index: number[] = [];
  for (let r = 1; r <= RINGS; r++) {
    for (let s = 0; s < SPOKES; s++) {
      const a = (s / SPOKES) * Math.PI * 2;
      const x = Math.cos(a) * MOUND_RADIUS * (r / RINGS);
      const z = MOUND_CENTRE_Z + Math.sin(a) * MOUND_RADIUS * (r / RINGS);
      positions.push(x, r === RINGS ? 0 : groundHeight(x, z), z);
      const next = (s + 1) % SPOKES;
      const at = (ring: number, spoke: number): number =>
        ring ? 1 + (ring - 1) * SPOKES + spoke : 0;
      if (r === 1) index.push(0, at(1, next), at(1, s));
      else {
        index.push(at(r - 1, s), at(r - 1, next), at(r, next), at(r - 1, s), at(r, next), at(r, s));
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
};

/** Behind the fence, where the floor of the bullpens begins, and how fine its grid is, metres. */
const PEN_FROM = 0.3;
const PEN_GRID = 0.3;

/** The floor of one bullpen with its mound, and at each point how far the dirt is. */
const penGeometry = (team: 0 | 1): BufferGeometry => {
  const along = stops(...penEnds(team), PEN_GRID);
  const across = stops(PEN_FROM, BULLPEN.depth, PEN_GRID);
  const positions: number[] = [];
  const dirt: number[] = [];
  for (const u of along)
    for (const out of across) {
      const [x, z] = offsetPoint(u, out);
      positions.push(x, groundHeight(x, z), z);
      dirt.push(penDirt(penSpotAt(team, [x, z])));
    }
  const index: number[] = [];
  const row = across.length;
  for (let i = 0; i < along.length - 1; i++)
    for (let k = 0; k < row - 1; k++) {
      const a = i * row + k;
      index.push(a, a + row, a + row + 1, a, a + row + 1, a + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("dirt", new BufferAttribute(new Float32Array(dirt), 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
};

const groundMaterial = (
  detail: Texture,
  pictures: GroundPictures,
  wall: ReturnType<typeof createWallMap>,
  design: ParkDesign,
  { bumps, bullpen }: { bumps: boolean; bullpen: boolean },
): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  if (bullpen) material.defines = { ...material.defines, BULLPEN: "" };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: detail };
    shader.uniforms.grassPhoto = { value: pictures.grass };
    shader.uniforms.clayPhoto = { value: pictures.clay };
    if (!bullpen) shader.uniforms.logoMap = { value: pictures.logos };
    shader.uniforms.wallMap = { value: wall.texture };
    shader.uniforms.wallMapFrame = { value: wall.frame };
    shader.uniforms.mowing = { value: MOWINGS.indexOf(design.mowing) };
    shader.uniforms.clayMix = { value: new Vector3(...design.clay) };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vGround;
#ifdef BULLPEN
attribute float dirt;
varying float vDirt;
#endif`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vGround = position;
#ifdef BULLPEN
vDirt = dirt;
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${GROUND_DECLARATIONS}`)
      .replace(
        "#include <map_fragment>",
        "diffuseColor.rgb = groundColor(vGround, cameraPosition - vGround);",
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace(
        "#include <normal_fragment_maps>",
        bumps
          ? /* glsl */ `
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        float fade = 1.0 - smoothstep(0.004, 0.03, length(fwidth(vGround.xz)));
        vec3 grad = sign(det) * (dFdx(gBump) * r1 + dFdy(gBump) * r2) * 0.012 * fade;
        normal = normalize(abs(det) * normal - grad);`
          : "",
      );
  };
  return material;
};

/** First, second, third, home and the pitching rubber. */
const basesGeometry = (): BufferGeometry => {
  const b = new MeshBuilder();
  const white = "#e9e6df";
  const half = 0.2286;
  BASES.forEach(([x, z], i) => {
    // First and third sit inside the lines; second is centred on its spot.
    const shift = i === 1 ? 0 : half;
    const inward: Point =
      i === 0
        ? [x - shift * Math.SQRT2, 0, z]
        : i === 2
          ? [x + shift * Math.SQRT2, 0, z]
          : [x, 0, z];
    b.box(inward, [half, 0.032, half], Math.PI / 4, white);
  });
  b.box(
    [RUBBER[0], groundHeight(...RUBBER) - 0.02, RUBBER[1] - 0.076],
    [0.305, 0.016, 0.076],
    0,
    white,
  );
  const y = 0.012;
  const w = 0.2159;
  b.quad([w, y, -w], [w, y, -2 * w], [-w, y, -2 * w], [-w, y, -w], white);
  b.quad([0, y, 0], [w, y, -w], [-w, y, -w], [0, y, 0], white);
  return b.build();
};

export interface Ground {
  group: Group;
  dispose(): void;
}

export const createGround = (
  detail: Texture,
  pictures: GroundPictures,
  design: ParkDesign,
  bumps: boolean,
): Ground => {
  const wall = createWallMap();
  const [material, pens] = [false, true].map((bullpen) =>
    groundMaterial(detail, pictures, wall, design, { bumps, bullpen }),
  );
  const white = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const group = new Group();
  const parts = [
    new Mesh(flatGeometry(), material),
    new Mesh(moundGeometry(), material),
    new Mesh(basesGeometry(), white),
    new Mesh(penGeometry(0), pens),
    new Mesh(penGeometry(1), pens),
  ];
  for (const mesh of parts) {
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {
    group,
    dispose: () => {
      parts.forEach((mesh) => mesh.geometry.dispose());
      material.dispose();
      pens.dispose();
      white.dispose();
      wall.texture.dispose();
    },
  };
};
