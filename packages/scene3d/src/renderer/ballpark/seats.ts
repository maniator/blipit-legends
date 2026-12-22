import {
  BufferGeometry,
  type Camera,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshStandardMaterial,
  Sphere,
  Vector3,
} from "three";

import type { QualityLevel } from "../types";
import { shade } from "./bowl";
import type { ParkDesign } from "./design";
import { MeshBuilder } from "./meshBuilder";
import { buildSeats, SEAT_WIDTH, SECTIONS } from "./stands";
import { createView } from "./visibility";

/** Stadium seats, drawn for visible sections only: moulded chairs close up, plain ones beyond. */

const HALF = SEAT_WIDTH / 2 - 0.035;

/** Fans are posed to fit this chair: see `CHAIR` in `packages/scene3d/scripts/ballpark/fans/poses.py`. */
export const CHAIR = {
  back: [[-0.26, 0.42], [-0.33, 0.62], [-0.37, 0.86]],
  thick: 0.025,
} as const; // prettier-ignore

const nearSeat = (color: string): BufferGeometry => {
  const b = new MeshBuilder();
  const pan = [[-0.24, 0.4], [-0.02, 0.4], [0.16, 0.44], [0.18, 0.41]] as const; // prettier-ignore
  const ribbon = (line: readonly (readonly [number, number])[], tint: string): void => {
    for (let i = 1; i < line.length; i++) {
      const [z0, y0] = line[i - 1]!;
      const [z1, y1] = line[i]!;
      const w = HALF * (i === line.length - 1 ? 0.92 : 1);
      b.quad([-HALF, y0, z0], [HALF, y0, z0], [w, y1, z1], [-w, y1, z1], tint);
      b.quad([HALF, y0 - 0.01, z0 - 0.025], [-HALF, y0 - 0.01, z0 - 0.025], [-w, y1 - 0.01, z1 - 0.025], [w, y1 - 0.01, z1 - 0.025], shade(tint, 0.8)); // prettier-ignore
    }
  };
  ribbon(CHAIR.back, color);
  ribbon([...pan].reverse(), shade(color, 1.1));
  for (const x of [-1, 1]) {
    b.box([x * (HALF + 0.025), 0, -0.2], [0.016, 0.2, 0.06], 0, "#2b2f30");
    b.box([x * (HALF + 0.025), 0.58, -0.09], [0.024, 0.016, 0.2], 0, "#33383a");
  }
  return b.build();
};

const farSeat = (color: string): BufferGeometry =>
  new MeshBuilder()
    .quad([-HALF, 0.4, -0.27], [HALF, 0.4, -0.27], [HALF, 0.85, -0.37], [-HALF, 0.85, -0.37], color)
    .quad(
      [-HALF, 0.42, 0.17],
      [HALF, 0.42, 0.17],
      [HALF, 0.4, -0.27],
      [-HALF, 0.4, -0.27],
      shade(color, 1.1),
    )
    .quad(
      [-HALF, 0.05, 0.16],
      [HALF, 0.05, 0.16],
      [HALF, 0.42, 0.17],
      [-HALF, 0.42, 0.17],
      shade(color, 0.45),
    )
    .build();

const instanced = (base: BufferGeometry, capacity: number): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();
  geometry.index = base.index;
  for (const [name, attribute] of Object.entries(base.attributes))
    geometry.setAttribute(name, attribute);
  const place = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute("place", place);
  geometry.instanceCount = 0;
  geometry.boundingSphere = new Sphere(new Vector3(), 400);
  return geometry;
};

const seatMaterial = (): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 place;\nvarying float vShade;",
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        float cs = cos(place.w), sn = sin(place.w);
        mat3 turn = mat3(cs, 0.0, -sn, 0.0, 1.0, 0.0, sn, 0.0, cs);
        // Sun-faded unevenly, and darker down where legs and the next row block the light.
        float faded = fract(sin(dot(place.xz, vec2(12.99, 78.23))) * 43758.5);
        vShade = (0.16 + 0.62 * smoothstep(0.3, 0.95, position.y)) * (0.8 + 0.3 * faded);
        objectNormal = turn * objectNormal;`,
      )
      .replace("#include <begin_vertex>", "vec3 transformed = turn * position + place.xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vShade;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.25) * vShade;",
      );
  };
  return material;
};

export const createSeats = (design: ParkDesign, quality: QualityLevel, light = 1) => {
  const seats = buildSeats();
  const places = new Float32Array(seats.length * 4);
  const ranges = SECTIONS.map(() => ({ start: 0, count: 0 }));
  seats.forEach((s, i) => {
    places.set([s.x, s.y, s.z, s.yaw], i * 4);
    const range = ranges[s.section]!;
    if (range.count++ === 0) range.start = i;
  });
  const nearLimit = quality === "low" ? 0 : quality === "medium" ? 900 : 2400;
  const near = instanced(nearSeat(design.seat), Math.max(1, nearLimit));
  const far = instanced(farSeat(design.seat), seats.length);
  const material = seatMaterial();
  material.color.setScalar(light);
  const meshes = [new Mesh(near, material), new Mesh(far, material)];
  const filmed = instanced(farSeat(design.seat), seats.length);
  const filmedMesh = new Mesh(filmed, material);
  filmedMesh.visible = false;
  const group = new Group();
  meshes.forEach((m) => {
    m.receiveShadow = true;
    group.add(m);
  });
  group.add(filmedMesh);
  const view = createView();
  let drawn = "";
  let drawnFilm = "";
  return {
    group,
    /** Plain seats for a second camera, until the function it returns is called. */
    film: (camera: Camera): (() => void) => {
      const ids = view.sections(camera).map(({ id }) => id).sort((a, b) => a - b); // prettier-ignore
      if (ids.join() !== drawnFilm) {
        drawnFilm = ids.join();
        const list = filmed.getAttribute("place") as InstancedBufferAttribute;
        let n = 0;
        for (const id of ids) {
          const { start, count } = ranges[id]!;
          list.array.set(places.subarray(start * 4, (start + count) * 4), n * 4);
          n += count;
        }
        filmed.instanceCount = n;
        list.clearUpdateRanges();
        list.addUpdateRange(0, n * 4);
        list.needsUpdate = true;
      }
      const shown = meshes.map((m) => m.visible);
      meshes.forEach((m) => (m.visible = false));
      filmedMesh.visible = filmed.instanceCount > 0;
      return () => {
        meshes.forEach((m, i) => (m.visible = shown[i]!));
        filmedMesh.visible = false;
      };
    },
    update: (camera: Camera): void => {
      const visible = view.sections(camera);
      const key = visible.map((v) => v.id * 2 + Number(v.pixels > 70)).sort((a, b) => a - b).join(); // prettier-ignore
      if (key === drawn) return;
      drawn = key;
      const lists = [near, far].map((g) => g.getAttribute("place") as InstancedBufferAttribute);
      const counts = [0, 0];
      for (const { id, pixels } of visible) {
        const { start, count } = ranges[id]!;
        const which = pixels > 70 && counts[0]! + count <= nearLimit ? 0 : 1;
        lists[which]!.array.set(
          places.subarray(start * 4, (start + count) * 4),
          counts[which]! * 4,
        );
        counts[which]! += count;
      }
      [near, far].forEach((g, i) => {
        g.instanceCount = counts[i]!;
        lists[i]!.clearUpdateRanges();
        lists[i]!.addUpdateRange(0, counts[i]! * 4);
        lists[i]!.needsUpdate = true;
        meshes[i]!.visible = counts[i]! > 0;
      });
    },
    dispose: (): void => {
      near.dispose();
      far.dispose();
      filmed.dispose();
      material.dispose();
    },
  };
};
