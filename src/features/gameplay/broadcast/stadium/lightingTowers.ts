import * as THREE from "three";

import type { StadiumMaterials } from "./materials";
import { outline, stadiumBowl } from "./stands";
import { batch, brace, type Dimensions, type Part } from "./venueParts";

export function createLightingTowers(group: THREE.Group, materials: StadiumMaterials) {
  const lights: Part[] = [],
    frames: Part[] = [];
  const ring = outline(stadiumBowl(), 31.5);
  // Surveyed outside the upper deck so the support legs never cross the seats.
  for (const index of [0, 36, 38, 40, 45, 47]) {
    const { x, z } = ring[index];
    const yaw = Math.atan2(-x, 25 - z);
    const tilt = Math.atan2(37.5, Math.hypot(x, 25 - z));
    const head = new THREE.Euler(tilt, yaw, 0, "YXZ");
    const aim = (u: number, v: number, d: number): Dimensions => {
      const pos = new THREE.Vector3(u, v, d).applyEuler(head);
      return [x + pos.x, 37.5 + pos.y, z + pos.z];
    };
    const leg = (side: number, depth: number, h: number): Dimensions => [
      x + side * Math.cos(yaw) + depth * Math.sin(yaw),
      h,
      z - side * Math.sin(yaw) + depth * Math.cos(yaw),
    ];
    for (const side of [-1, 1]) {
      for (const depth of [-0.7, 0.7]) {
        frames.push({ size: [0.18, 36, 0.18], at: leg(side, depth, 18), yaw });
      }
      for (let level = 0; level < 12; level++) {
        const direction = level % 2 === 0 ? 1 : -1;
        frames.push(
          brace(
            leg(-direction, side * 0.7, 3 * level),
            leg(direction, side * 0.7, 3 * level + 3),
            0.09,
          ),
          brace(
            leg(side, -direction * 0.7, 3 * level),
            leg(side, direction * 0.7, 3 * level + 3),
            0.09,
          ),
        );
      }
    }
    frames.push(
      { size: [7.55, 0.15, 2.5], at: [x, 35.35, z], yaw },
      { size: [7.55, 3.45, 0.5], at: aim(0, 0, 0), yaw, tilt },
    );
    for (let row = -1; row <= 1; row++) {
      for (let i = 0; i < 8; i++) {
        lights.push({
          size: [0.815, 0.815, 0.22],
          at: aim(-3.15 + i * 0.9, row, 0.325),
          yaw,
          tilt,
        });
      }
    }
  }
  batch(group, "Tower steel", materials.rail, frames);
  const reflectors = new THREE.MeshStandardMaterial({
    name: "Floodlights",
    color: 0xfbf8ed,
    emissive: 0xfff6dd,
    emissiveIntensity: 0.1,
    roughness: 0.28,
  });
  batch(
    group,
    "Tower lamps",
    reflectors,
    lights,
    new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2),
  );
}
