import {
  DynamicDrawUsage,
  Group,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  type Material,
  Mesh,
  Sphere,
  type Texture,
  Vector3,
} from "three";

import type { CrowdLibrary } from "./library";
import { createCrowdMaterial } from "./shader";

export const FLOATS = 8;
const WALK_FLOATS = 12;

/** One draw call: every visible person with the same body at the same level of detail. */
export interface Batch {
  data: Float32Array;
  count: number;
  capacity: number;
  /** Sends the first `count` people to the GPU. */
  flush(): void;
}

interface BatchOptions {
  library: CrowdLibrary;
  people: Texture;
  letters: Texture;
  body: number;
  level: number;
  capacity: number;
  rich: boolean;
  walking?: boolean;
  light: number;
}

export const createBatches = () => {
  const group = new Group();
  const owned: { geometry: InstancedBufferGeometry; material: Material }[] = [];
  const add = (o: BatchOptions): Batch => {
    const source = o.library.bodies[o.body]!.levels[o.level]!;
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(source.index);
    geometry.setAttribute("rest", source.getAttribute("position"));
    // It must be called "normal": without one, three.js falls back to flat shading.
    geometry.setAttribute("normal", source.getAttribute("normal"));
    geometry.setAttribute("uv", source.getAttribute("uv"));
    for (const move of ["gape", "purse"]) {
      const by = source.getAttribute(move);
      if (by) geometry.setAttribute(move, by);
    }
    geometry.setAttribute("skin", source.getAttribute("skin"));
    for (const shape of ["heft", "bend"]) {
      const by = source.getAttribute(shape);
      if (by) geometry.setAttribute(shape, by);
    }
    const stride = o.walking ? WALK_FLOATS : FLOATS;
    const data = new Float32Array(Math.max(1, o.capacity) * stride);
    const buffer = new InstancedInterleavedBuffer(data, stride);
    buffer.setUsage(DynamicDrawUsage);
    geometry.setAttribute("pose", new InterleavedBufferAttribute(buffer, 4, 0));
    geometry.setAttribute("gaze", new InterleavedBufferAttribute(buffer, 4, 4));
    if (o.walking) geometry.setAttribute("spot", new InterleavedBufferAttribute(buffer, 4, 8));
    geometry.instanceCount = 0;
    geometry.boundingSphere = new Sphere(new Vector3(), 400);
    const material = createCrowdMaterial(o);
    const mesh = new Mesh(geometry, material);
    // Sections are culled before people reach a batch.
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.receiveShadow = o.level < 3;
    group.add(mesh);
    owned.push({ geometry, material });
    const batch: Batch = {
      data,
      count: 0,
      capacity: o.capacity,
      flush: () => {
        geometry.instanceCount = batch.count;
        mesh.visible = batch.count > 0;
        if (!batch.count) return;
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, batch.count * stride);
        buffer.needsUpdate = true;
      },
    };
    return batch;
  };
  return {
    group,
    add,
    dispose: (): void => {
      for (const { geometry, material } of owned) {
        geometry.dispose();
        material.dispose();
      }
    },
  };
};
