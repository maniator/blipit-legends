import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  MathUtils,
  SkinnedMesh,
  Texture,
  Uint8BufferAttribute,
  Vector3,
} from "three";

import type { VisualAppearance } from "./appearance";
import type { AnimationName } from "./types";

const { smoothstep } = MathUtils;

/** Tint only the iris annuli on the v1 map, keeping the original pupils,
 * radial grain, limbal rings and whites. The material provides the gloss. */
export function irisMap(source: Texture, tint: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return source;
  context.drawImage(source.image as CanvasImageSource, 0, 0);
  context.fillStyle = tint;
  context.globalAlpha = 0.56;
  for (const [x, y] of [
    [181, 77],
    [74, 182],
  ]) {
    context.beginPath();
    context.arc(x, y, 27, 0, Math.PI * 2);
    context.arc(x, y, 10, 0, Math.PI * 2);
    context.fill("evenodd");
  }
  const map = new CanvasTexture(canvas);
  map.flipY = source.flipY;
  map.colorSpace = source.colorSpace;
  return map;
}

/** The v1 skin atlas registers the face sideways, centred on row 529.
 * Paint fine tapered brows once per shared map, before creating batting gloves. */
export function addBrows(texture: Texture) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.drawImage(texture.image as CanvasImageSource, 0, 0);
  context.strokeStyle = "rgba(35,21,13,.27)";
  context.lineWidth = 0.65;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 175; i++) {
      const t = i / 175;
      const width = 6.5 - 4.4 * t;
      const spread = ((i * 0.618034 + side * 0.25 + 1) % 1) - 0.5;
      const root = 845 - 4.3 * Math.sin(Math.PI * t) + t + width * spread;
      const y = 529.4 + side * (13 + 41 * t);
      const length = side * (3 + 3 * t);
      context.beginPath();
      context.moveTo(root, y);
      context.quadraticCurveTo(root - 1.2, y + length * 0.5, root - 2.6 + 5 * t, y + length);
      context.stroke();
    }
  }
  texture.image = canvas;
  texture.needsUpdate = true;
}

// Measurements are millimetres in the v1 player's head frame. Derive the fold
// from the tapered opening between the two lid rims, on both sides of the face.
function closeLid(x: number, y: number, z: number, delta: Vector3) {
  delta.set(0, 0, 0);
  x = Math.abs(x);
  if (x < 16 || x > 46 || y < 25 || y > 51 || z < 85) return;
  const arc = Math.max(0, 1 - (Math.abs(x - 31) / 14.2) ** 2.45);
  const upper = y > 36 + (x - 31) * 0.05;
  const rim = upper ? 36 + 4.8 * arc : 35.5 - 2.4 * arc;
  const fold = 1 - smoothstep(Math.abs(y - rim), 1, upper ? 9 : 6);
  // The upper lid travels further. Both glide over the cornea as they meet.
  const amount = arc * fold * smoothstep(z, 85, 94);
  delta.set(0, upper ? -6.9 : 2.12, upper ? 0.82 : 0.65).multiplyScalar(amount / 1000);
}

function pigment(x: number, y: number, z: number, colors: Uint8BufferAttribute, i: number) {
  // Follow the orbital ridges and lid line so the detail stays registered
  // when the head turns. Leave the existing skin texture on the body intact.
  if (y < -86 || y > 90 || z < 28) return;
  const socket = Math.exp(-(((x - 31) / 21) ** 2 + ((y - 39) / 12) ** 2));
  const cheek = Math.exp(-(((x - 47) / 22) ** 2 + ((y - 11) / 19) ** 2));
  const nostril = Math.exp(-(((x - 10) / 6) ** 2 + ((y + 9) / 4) ** 2));
  const tone = 1 - 0.17 * socket - 0.2 * nostril;
  colors.setXYZ(i, tone, tone * (1 - 0.11 * cheek), tone * (1 - 0.14 * cheek));
}

// A positive weight furrows the brow and tightens the lips. Unwinding
// those muscles lifts the cheeks and mouth corners in celebration.
function effort(x: number, y: number, z: number, delta: Vector3) {
  delta.set(0, 0, 0);
  if (z < 70 || y < -70 || y > 85) return;
  const side = Math.sign(x);
  const brow =
    Math.exp(-(((Math.abs(x) - 16) / 20) ** 2 + ((y - 55) / 10) ** 2)) * smoothstep(y, 42, 50);
  const corner = Math.exp(-(((Math.abs(x) - 24) / 14) ** 2 + ((y + 33) / 15) ** 2));
  const cheek = Math.exp(-(((Math.abs(x) - 45) / 17) ** 2 + ((y + 9) / 22) ** 2));
  delta
    .set(
      -side * smoothstep(Math.abs(x), 0, 12) * (1.7 * brow + 2.25 * corner),
      -3.2 * brow - 3.65 * corner - 1.5 * cheek,
      0.85 * brow + 1.3 * corner - 0.8 * cheek,
    )
    .multiplyScalar(smoothstep(z, 70, 92) / 1000);
  if (delta.lengthSq() < 1e-11) delta.set(0, 0, 0);
}

/** Build shared relative blend shapes before the first actor is cloned. */
export function prepareFace(skin: SkinnedMesh) {
  const { geometry, skeleton, morphTargetDictionary, morphTargetInfluences } = skin;
  const morphs = geometry.morphAttributes;
  if (
    !morphs.position ||
    !morphs.normal ||
    !morphTargetDictionary ||
    !morphTargetInfluences ||
    morphTargetDictionary.Blink !== undefined
  )
    return;
  const head = skeleton.boneInverses[skeleton.bones.findIndex((b) => b.name === "head")];
  if (!head) return;
  const { position, normal } = geometry.attributes;
  const colors = new Uint8BufferAttribute(new Uint8Array(position.count * 3).fill(255), 3, true);
  const delta = new Vector3();
  const point = new Vector3();
  for (const [name, offset] of [
    ["Blink", closeLid],
    ["Effort", effort],
  ] as const) {
    const deformed = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(head).multiplyScalar(1000);
      if (name === "Blink") pigment(Math.abs(point.x), point.y, point.z, colors, i);
      offset(point.x, point.y, point.z, delta);
      point.fromBufferAttribute(position, i).add(delta);
      deformed.setXYZ(i, point.x, point.y, point.z);
    }
    const shape = new BufferGeometry().setIndex(geometry.index).setAttribute("position", deformed);
    shape.computeVertexNormals();
    const normals = shape.attributes.normal;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(deformed, i).sub(delta.fromBufferAttribute(position, i));
      deformed.setXYZ(i, point.x, point.y, point.z);
      if (point.lengthSq() === 0) normals.setXYZ(i, 0, 0, 0);
      else {
        point.fromBufferAttribute(normals, i).sub(delta.fromBufferAttribute(normal, i));
        normals.setXYZ(i, point.x, point.y, point.z);
      }
    }
    morphTargetDictionary[name] = morphs.position.length;
    morphs.position.push(deformed);
    morphs.normal.push(normals);
    morphTargetInfluences.push(0);
  }
  geometry.setAttribute("color", colors);
}

export function facePose(skin: SkinnedMesh, appearance: VisualAppearance) {
  const weights = skin.morphTargetInfluences;
  if (!weights || !skin.morphTargetDictionary) return;
  const { NoseWidth, JawShape, Blink, Effort } = skin.morphTargetDictionary;
  if (NoseWidth === undefined || JawShape === undefined) return;
  weights[NoseWidth] = appearance.nose;
  weights[JawShape] = appearance.jaw;
  if (Blink === undefined || Effort === undefined) return;
  return (animation: AnimationName, progress: number) => {
    const t = progress - appearance.blinkPhase;
    // In the 2.5 second idle cycle, close in 60ms and reopen in 110ms.
    // During active play keep both eyes open, narrowing slightly under effort.
    if (animation === "idle") {
      weights[Blink] = smoothstep(t, -0.026, -0.002) * (1 - smoothstep(t, 0.002, 0.046));
      weights[Effort] = 0;
    } else {
      const active =
        animation === "pitch" ||
        animation === "stretch" ||
        animation === "swing" ||
        animation === "miss" ||
        animation === "throw" ||
        animation === "bunt";
      const peak = smoothstep(progress, 0.18, 0.52) * (1 - smoothstep(progress, 0.68, 0.98));
      weights[Blink] = active ? 0.2 * peak : 0;
      weights[Effort] = active ? 0.74 * peak : animation === "celebrate" ? -peak : 0;
    }
  };
}
