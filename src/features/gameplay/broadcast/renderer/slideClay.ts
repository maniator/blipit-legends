import { BASES, distanceXZ, INFIELD_HEIGHT } from "@feat/gameplay/broadcast/model/field";
import type { AnimatedPlayer } from "@feat/gameplay/broadcast/model/types";
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  Points,
  PointsMaterial,
  Sphere,
  Vector3,
} from "three";

import type { ResolvedQuality } from "./quality";

const count = 32;

// A feathered, granular footprint. Alpha falls off at the edges, so the
// small point sprites can overlap without a visible square or hard halo.
function clayTexture() {
  const side = 32;
  const data = new Uint8Array(side * side * 4).fill(255);
  for (let i = 0; i < side * side; i++) {
    const x = ((i % side) - 15.5) / 16;
    const y = (Math.floor(i / side) - 15.5) / 16;
    const a = Math.max(0, 1 - x * x - y * y);
    data[4 * i + 3] = a * a * (150 + 105 * Math.sin(113 * Math.sin(i * 47)));
  }
  const texture = new DataTexture(data, side, side);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** One transparent draw on the clay around second or third. Derive the
 * entire plume from the moving body, so a seek never leaves a particle
 * trail or paints a mark in another game. */
export function createSlideClay() {
  const geometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(count * 3), 3);
  const colors = new BufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("color", colors);
  geometry.boundingSphere = new Sphere(new Vector3(0, 0, -1.25), 2);
  const map = clayTexture();
  const material = new PointsMaterial({
    map,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    color: 0xca8a58,
  });
  const points = new Points(geometry, material);
  points.visible = false;
  points.onBeforeRender = (_renderer, _scene, camera) => {
    // PointsMaterial accounts for distance and viewport, but not lens zoom.
    material.size = 0.245 * camera.projectionMatrix.elements[5];
  };

  function update(player: AnimatedPlayer | undefined, preset: ResolvedQuality) {
    points.visible = false;
    if (preset === "low" || preset === "medium") return;
    const slide = player?.hands?.slide;
    const bag = player?.attempt?.destination;
    if (
      !player ||
      !slide ||
      (bag !== 2 && bag !== 3) ||
      distanceXZ(player.position, BASES[bag]) > 3.6
    )
      return;
    const head = slide.style === "headfirst";
    const start = head ? 0.47 : 0.42;
    const t = (player.motionProgress - start) / (0.827 - start);
    if (t <= 0 || t >= 1) return;
    points.visible = true;
    points.position.fromArray(player.position);
    points.rotation.y = player.heading;
    for (let i = 0; i < count; i++) {
      const seed = ((i * 13) % count) / count;
      const age = (t - seed * 0.38) / 0.62;
      const f = Math.min(1, Math.max(0, age));
      const arc = 4 * f * (1 - f);
      const edge = (i % 2 ? 1 : -1) * (0.085 + 0.18 * seed + (0.19 + 0.25 * seed) * f);
      const height = INFIELD_HEIGHT + 0.025 + (0.04 + 0.14 * seed) * arc;
      // Spray from chest and forearms on a dive, from heel and hip
      // on a bent leg. Leave the leading hand or shoe and tag visible.
      const origin = head ? 0.68 : slide.hook ? 0.47 : 0.35;
      const back = origin + ((i * 7) % 13) * 0.053 + f * (1.02 - 0.74 * seed);
      positions.setXYZ(i, edge, height, -back);
      const light = 0.76 + seed * 0.5;
      colors.setXYZW(i, light, light, light, arc * (0.6 - 0.32 * f));
    }
    positions.needsUpdate = colors.needsUpdate = true;
  }

  return {
    points,
    update,
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}
