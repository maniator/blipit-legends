import { MathUtils, SkinnedMesh } from "three";

/** At the inseam, adjacent source vertices are sometimes bound exclusively
 * to opposite thighs. Blend across the gusset and back into the pelvis to
 * keep the triangles continuous through a squat or split stride. */
function fitInseam({ geometry, skeleton }: SkinnedMesh) {
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const bones = ["leftThigh", "rightThigh", "hips", "spine"].map((name) =>
    skeleton.bones.findIndex((b) => b.name === name),
  );
  if (bones.includes(-1)) return;
  const { smoothstep, lerp } = MathUtils;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i);
    // Share the load one ring farther down each leg. The folded thigh
    // would otherwise pull the whole inseam across a single row of faces.
    if (y < 0.667 || y > 0.966 || Math.abs(x) > 0.126) continue;
    const blend =
      smoothstep(y, 0.667, 0.762) *
      (1 - smoothstep(y, 0.89, 0.966)) *
      (1 - smoothstep(Math.abs(x), 0.048, 0.126));
    const legs =
      (1 - smoothstep(y, 0.734, 0.97)) * (0.73 + 0.24 * smoothstep(Math.abs(x), 0.008, 0.071));
    const left = legs * smoothstep(x, -0.054, 0.054);
    const pelvis = (1 - legs) * 0.48;
    const target = [left, legs - left, pelvis, 1 - legs - pelvis];
    const original = [0, 0, 0, 0];
    for (let j = 0; j < 4; j++) {
      const b = bones.indexOf(skinIndex.getComponent(i, j));
      original[b < 0 ? 3 : b] += skinWeight.getComponent(i, j);
    }
    for (let j = 0; j < 4; j++) {
      skinIndex.setComponent(i, j, bones[j]);
      skinWeight.setComponent(i, j, lerp(original[j], target[j], blend));
    }
  }
}

/** The source shirt falls over the hips. Raise the hem to the trouser waist
 * and redistribute the tail's thigh weights so a leg lift doesn't pull down
 * the placket. The geometry is shared by all the factory's actors. */
export function fitUniform(uniform: SkinnedMesh) {
  const { geometry, skeleton } = uniform;
  if (geometry.userData.tucked) return;
  fitInseam(uniform);
  const { position, normal, uv, skinIndex, skinWeight } = geometry.attributes;
  const originalNormals = normal.clone();
  const bone = (name: string) => skeleton.bones.findIndex((b) => b.name === name);
  const spine = bone("spine"),
    hips = bone("hips");
  const legs = [bone("leftThigh"), bone("rightThigh")];
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    // The separate trouser islands start at row 225 on the 512 px atlas.
    if (uv.getY(i) * 512 > 215 || y > 1.18) continue;
    const amount = 1 - MathUtils.smoothstep(y, 0.93, 1.18);
    const taper = 1 - 0.036 * (1 - MathUtils.smoothstep(y, 0.94, 0.985));
    position.setXYZ(
      i,
      position.getX(i) * taper,
      y + 0.062 * amount,
      0.02 + (position.getZ(i) - 0.02) * taper,
    );
    let torso = -1;
    for (let j = 0; j < 4; j++) {
      const id = skinIndex.getComponent(i, j);
      if (id === spine || (id === hips && torso < 0)) torso = j;
    }
    if (torso < 0) continue;
    for (let j = 0; j < 4; j++) {
      if (!legs.includes(skinIndex.getComponent(i, j))) continue;
      const weight = skinWeight.getComponent(i, j);
      const transfer = 0.67 * amount * weight;
      skinWeight.setComponent(i, j, weight - transfer);
      skinWeight.setComponent(i, torso, skinWeight.getComponent(i, torso) + transfer);
    }
  }
  geometry.computeVertexNormals();
  // Keep the artist's continuous normals across the split UV seams of
  // the shoulders, neckline, sleeves and trousers.
  for (let i = 0; i < position.count; i++) {
    if (uv.getY(i) * 512 > 215 || position.getY(i) > 1.18) {
      normal.setXYZ(i, originalNormals.getX(i), originalNormals.getY(i), originalNormals.getZ(i));
    }
  }
  geometry.userData.tucked = true;
}

function trim(c: CanvasRenderingContext2D, ink: string) {
  // Trace each UV island. The two sleeves wrap in opposite directions.
  c.beginPath();
  c.moveTo(64, 5);
  c.quadraticCurveTo(66, 40, 92, 40);
  c.quadraticCurveTo(118, 40, 120, 5);
  c.moveTo(248, 24);
  c.quadraticCurveTo(274, 48, 302, 24);
  c.moveTo(369, 122);
  c.quadraticCurveTo(410, 93, 465, 121);
  c.moveTo(369, 204);
  c.quadraticCurveTo(423, 182, 465, 202);
  c.lineWidth = 5;
  c.strokeStyle = "rgba(8,12,19,.4)";
  c.stroke();
  c.lineWidth = 2;
  c.strokeStyle = ink;
  c.stroke();
}

function buttons(c: CanvasRenderingContext2D, ink: string, bottom: number) {
  // Folded placket with a narrow contrast welt along its outer edge.
  c.fillStyle = "rgba(0,0,0,.34)";
  c.fillRect(87, 39, 2, bottom - 39);
  c.fillRect(97, 39, 1, bottom - 39);
  c.fillStyle = "rgba(255,255,255,.09)";
  c.fillRect(89, 39, 8, bottom - 39);
  c.fillStyle = ink;
  c.globalAlpha = 0.8;
  c.fillRect(88.4, 39, 1.15, bottom - 39);
  c.globalAlpha = 1;
  for (let y = 48; y < bottom - 4; y += 23) {
    c.fillStyle = "rgba(0,0,0,.55)";
    c.beginPath();
    c.arc(93.4, y + 0.5, 2.15, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ink;
    c.beginPath();
    c.arc(93, y, 1.85, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(65,63,62,.8)";
    c.fillRect(92, y - 0.42, 0.7, 0.85);
    c.fillRect(93.4, y - 0.42, 0.7, 0.85);
  }
}

function belt(c: CanvasRenderingContext2D, pants: string) {
  for (const [x, y] of [
    [93, 185],
    [275, 189],
  ]) {
    c.fillStyle = pants;
    c.fillRect(x - 89, y, 178, 23);
    c.fillStyle = "#141922";
    c.fillRect(x - 89, y, 178, 12);
    c.fillStyle = "#343742";
    c.fillRect(x - 89, y + 1, 178, 1);
    for (const d of [-73, -43, -18, 18, 43, 73]) {
      c.fillStyle = "#24252a";
      c.fillRect(x + d - 1.4, y, 5, 13);
      c.fillStyle = pants;
      c.fillRect(x + d - 2, y, 4, 13);
    }
  }
  c.fillStyle = "#a5a5a1";
  c.fillRect(85, 186, 16, 10);
  c.fillStyle = "#262733";
  c.fillRect(87, 187.5, 12, 7);
  c.fillStyle = "#a5a5a1";
  c.fillRect(87, 190, 7, 1.4);
}

export function jerseyDetails(
  c: CanvasRenderingContext2D,
  ink: string,
  pants: string,
  umpire: boolean,
) {
  trim(c, ink);
  buttons(c, ink, umpire ? 68 : 185);
  belt(c, pants);
}
