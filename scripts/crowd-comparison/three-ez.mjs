import { InstancedMesh2 } from "@three.ez/instanced-mesh";
import * as THREE from "three";

// Keep geometry, layout, colors, density and animation under the original
// stadium's control. This adapter only replaces submitted spectator batches.

function replaceOnce(source, from, to) {
  if (source.split(from).length !== 2) throw Error("Production shader changed at " + from);
  return source.replace(from, to);
}

function adaptMaterial(original, category) {
  const material = original.clone();
  const key = original.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "-ez-" + category;
  material.onBeforeCompile = (shader, renderer) => {
    original.onBeforeCompile.call(original, shader, renderer);
    let s = shader.vertexShader;
    if (category === "boxes") {
      // Raw instanced attributes advance in draw order. Three.ez instead
      // indexes the surviving seats through an indirection buffer.
      s = replaceOnce(s, "attribute vec2 fanAddress;", "vec2 fanAddress;");
      s = replaceOnce(
        s,
        "#include <color_vertex>",
        "fanAddress = ezSeat;\n#include <color_vertex>",
      );
    } else if (s.includes("vec3 moveSpectator(")) {
      // Three.ez creates a local matrix in batching_vertex. Pass the seat
      // coordinate explicitly to the existing global motion function.
      s = replaceOnce(
        s,
        "vec3 moveSpectator(vec3 p, inout vec3 n)",
        "vec3 moveSpectator(vec3 p, inout vec3 n, vec2 seat)",
      );
      s = replaceOnce(s, "vec2 seat = instanceMatrix[3].xz;", "");
      s = replaceOnce(
        s,
        "moveSpectator(position, objectNormal)",
        "moveSpectator(position, objectNormal, instanceMatrix[3].xz)",
      );
      if (s.includes("float wash =")) {
        // Apply the existing trouser color override after indirect color.
        const start = s.indexOf("#include <color_vertex>") + "#include <color_vertex>".length;
        const end = s.indexOf("#include <morphinstance_vertex>", start);
        if (end < start || !s.slice(start, end).includes("float wash ="))
          throw Error("Unexpected color block");
        const wash = s.slice(start, end);
        s = s.slice(0, start) + "\n" + s.slice(end);
        s = replaceOnce(s, "#include <batching_vertex>", "#include <batching_vertex>\n" + wash);
      }
    }
    shader.vertexShader = s;
  };
  return material;
}

// Each Three.ez mesh needs a unique index attribute. Keep static position,
// normal, material tint and index arrays shared, as they are in production.
function geometryFor(g) {
  const copy = new THREE.BufferGeometry();
  copy.name = g.name;
  copy.setIndex(g.index);
  for (const [key, a] of Object.entries(g.attributes))
    if (key !== "fanAddress") copy.setAttribute(key, a);
  for (const range of g.groups) copy.addGroup(range.start, range.count, range.materialIndex);
  copy.setDrawRange(g.drawRange.start, g.drawRange.count);
  // The current poses move hands, signs, hair and hats outside a resting
  // submesh's bounds. Cull every part against the same whole-body envelope.
  copy.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.65);
  copy.boundingBox = new THREE.Box3(
    new THREE.Vector3(-1.16, -0.18, -0.94),
    new THREE.Vector3(1.16, 2.65, 1.22),
  );
  return copy;
}

export function install(group, renderer, method) {
  const records = [],
    materials = new Map();
  const matrix = new THREE.Matrix4(),
    color = new THREE.Color(),
    seat = new THREE.Vector2();
  group.traverse((src) => {
    if (!src.isInstancedMesh || !src.count) return;
    const boxes = src.name === "Box seats" || src.name === "Lower bowl";
    if (!boxes && (!/^Spectator/.test(src.geometry.name) || !src.instanceColor)) return;
    const geometries = new Map();
    function geometry(g) {
      if (!geometries.has(g)) geometries.set(g, geometryFor(g));
      return geometries.get(g);
    }
    if (!materials.has(src.material))
      materials.set(src.material, adaptMaterial(src.material, boxes ? "boxes" : "distant"));
    const dst = new InstancedMesh2(geometry(src.geometry), materials.get(src.material), {
      renderer,
      capacity: src.count,
    });
    dst.frustumCulled = src.frustumCulled;
    dst.boundingSphere = src.boundingSphere?.clone() ?? null;
    dst.receiveShadow = src.receiveShadow;
    dst.castShadow = src.castShadow;
    dst.position.copy(src.position);
    dst.quaternion.copy(src.quaternion);
    dst.scale.copy(src.scale);
    dst.layers.mask = src.layers.mask;
    dst.renderOrder = src.renderOrder;
    dst.perObjectFrustumCulled = true;
    dst.sortObjects = false;
    const address = src.geometry.attributes.fanAddress;
    if (address) dst.initUniformsPerInstance({ vertex: { ezSeat: "vec2" } });
    dst.addInstances(src.count);
    for (let i = 0; i < src.count; i++) {
      src.getMatrixAt(i, matrix);
      dst.setMatrixAt(i, matrix);
      if (src.instanceColor) {
        src.getColorAt(i, color);
        dst.setColorAt(i, color);
      }
      if (address) dst.setUniformAt(i, "ezSeat", seat.fromBufferAttribute(address, i));
    }
    if (method === "bvh") dst.computeBVH({ margin: 0, accurateCulling: true });
    // Keep object ordering stable for depth ties. The original LOD controller
    // continues to update the detached mesh, including its geometry selection.
    const parent = src.parent;
    parent.children[parent.children.indexOf(src)] = dst;
    dst.parent = parent;
    src.parent = null;
    records.push({ src, dst, geometry, last: src.geometry });
  });
  if (!records.length) throw Error("No production spectators found");
  return () => {
    for (const entry of records) {
      const { src, dst, geometry } = entry;
      dst.visible = src.visible;
      if (entry.last !== src.geometry) {
        entry.last = src.geometry;
        dst.geometry = geometry(src.geometry);
      }
      if (src.count !== dst.instancesCount) throw Error("Attendance changed mid-run");
    }
  };
}
