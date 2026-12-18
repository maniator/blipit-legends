import * as THREE from "three";

import { box, outfieldArc, outsideNormal } from "./geometry";
import type { StadiumMaterials } from "./materials";

export interface StadiumScore {
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  inning: string;
}

export function createScoreboard(group: THREE.Group, materials: StadiumMaterials) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cannot create stadium scoreboard surface");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  box(group, { size: [31, 8.3, 1.3], at: [0, 12.3, 126], material: materials.dark });
  box(group, { size: [1.45, 10, 1.45], at: [-12, 5, 126], material: materials.rail });
  box(group, { size: [1.45, 10, 1.45], at: [12, 5, 126], material: materials.rail });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 7.4), material);
  display.position.set(0, 12.3, 125.32);
  display.rotation.y = Math.PI;
  group.add(display);
  let last: string | undefined;
  const update = (score?: StadiumScore) => {
    const key = JSON.stringify(score);
    if (key === last && last !== undefined) return;
    last = key;
    context.fillStyle = "#111e23";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.textAlign = "center";
    context.fillStyle = "#e7e2bb";
    context.font = "bold 46px sans-serif";
    context.fillText("BLIPIT LEGENDS", 512, 64, 970);
    context.fillStyle = "#53796a";
    context.fillRect(64, 85, 896, 3);
    if (score) {
      context.font = "bold 32px sans-serif";
      context.fillStyle = "#d3dee1";
      context.fillText(score.away.toUpperCase(), 235, 127, 350);
      context.fillText(score.home.toUpperCase(), 790, 127, 350);
      context.font = "bold 78px monospace";
      context.fillStyle = "#f4e2a1";
      context.fillText(String(score.awayScore), 235, 216);
      context.fillText(String(score.homeScore), 790, 216);
      context.font = "bold 32px sans-serif";
      context.fillText(score.inning, 512, 187, 200);
    } else {
      context.fillStyle = "#d3dee1";
      context.font = "34px sans-serif";
      context.fillText("LEGENDS BALLPARK", 512, 161);
    }
    tex.needsUpdate = true;
  };
  update();
  // Distance markers are actual geometry with original painted lettering.
  const arc = outfieldArc();
  for (const [index, distance] of [
    [2, "315"],
    [18, "400"],
    [34, "315"],
  ] as const) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext("2d");
    if (!ctx) continue;
    ctx.fillStyle = "#153d36";
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = "#e6dfc4";
    ctx.font = "bold 46px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(distance, 64, 48);
    const label = new THREE.CanvasTexture(c);
    label.colorSpace = THREE.SRGBColorSpace;
    const p = arc[index];
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.2),
      new THREE.MeshBasicMaterial({ map: label }),
    );
    // The corners curve toward the foul lines. Face along the local
    // wall normal so both ends of the lettering clear the padded panels.
    const normal = outsideNormal(arc[index - 1], arc[index + 1]);
    mesh.position.set(p.x - 0.29 * normal.x, 1.8, p.z - 0.29 * normal.z);
    mesh.rotation.y = Math.atan2(-normal.x, -normal.z);
    group.add(mesh);
  }
  return update;
}
