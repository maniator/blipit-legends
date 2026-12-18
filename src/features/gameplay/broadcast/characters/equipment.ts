import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";

import type { CharacterOptions } from "./types";

function surface(rows: number, cols: number, point: (u: number, v: number) => Vector3) {
  const position: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const p = point(c / cols, r / rows);
      position.push(p.x, p.y, p.z);
      if (r && c) {
        const i = r * (cols + 1) + c;
        index.push(i - cols - 2, i - cols - 1, i, i - cols - 2, i, i - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function line(points: Vector3[], radius: number, material: MeshStandardMaterial) {
  return new Mesh(new TubeGeometry(new CatmullRomCurve3(points), 16, radius, 5, false), material);
}

/** Original fitted cap and curved brim with crown-seam piping. */
function headwear(color: string, helmet: boolean, earSide: number) {
  const material = new MeshStandardMaterial({
    color,
    roughness: helmet ? 0.33 : 0.85,
    side: DoubleSide,
  });
  const seam = new MeshStandardMaterial({ color: 0x34383d, roughness: 0.9 });
  const group = new Group();
  function crown(u: number, v: number) {
    const azimuth = u * Math.PI * 2;
    const arc = v * Math.PI * 0.5;
    return new Vector3(
      Math.cos(azimuth) * Math.sin(arc) * 0.101,
      0.066 + Math.cos(arc) * 0.125,
      0.002 + Math.sin(azimuth) * Math.sin(arc) * 0.125,
    );
  }
  group.add(new Mesh(surface(14, 40, crown), material));
  group.add(
    new Mesh(
      surface(10, 24, (u, v) => {
        const angle = (u - 0.5) * 2.05;
        const radius = 0.098 + v * 0.09;
        return new Vector3(
          Math.sin(angle) * radius,
          0.067 - 0.021 * v - Math.abs(u - 0.5) ** 2 * 0.028,
          0.026 + Math.cos(angle) * radius,
        );
      }),
      material,
    ),
  );
  if (!helmet) {
    for (let i = 0; i < 6; i++) {
      group.add(
        line(
          Array.from({ length: 9 }, (_, j) => crown(i / 6, j / 8)),
          0.0008,
          seam,
        ),
      );
    }
  } else {
    group.add(
      new Mesh(
        surface(8, 14, (u, v) => {
          const angle = (u + 0.1) * Math.PI * 0.75;
          return new Vector3(
            earSide * (0.093 + Math.sin(v * Math.PI) * 0.009),
            0.08 - 0.095 * v,
            Math.cos(angle) * 0.053,
          );
        }),
        material,
      ),
    );
  }
  return group;
}

function baseballBat() {
  // Profile: flared knob, taped grip, tapered ash handle, rounded barrel.
  const points = [
    [0, 0],
    [0.027, 0],
    [0.027, 0.011],
    [0.015, 0.025],
    [0.014, 0.19],
    [0.017, 0.3],
    [0.024, 0.48],
    [0.031, 0.6],
    [0.033, 0.72],
    [0.031, 0.81],
    [0.02, 0.835],
    [0, 0.837],
  ];
  const bat = new Mesh(
    new LatheGeometry(
      points.map(([r, y]) => new Vector2(r, y)),
      24,
    ),
    new MeshStandardMaterial({ color: 0x9e7246, roughness: 0.43 }),
  );
  bat.name = "baseballBat";
  bat.position.set(0, -0.06, 0.025);
  bat.rotation.x = 0.17;
  return bat;
}

/** Contoured leather mitt with curved pocket, thumb lobe and sewn finger channels.
 * Geometry is authored in the hand's anatomical coordinates and covers the
 * actual skinned fingers, rather than attaching a tiny patch to the wrist. */
function fieldingGlove(hand: Object3D, side: string) {
  const leather = new MeshStandardMaterial({ color: 0x8d542f, roughness: 0.81, side: DoubleSide });
  const binding = new MeshStandardMaterial({ color: 0x51331e, roughness: 0.92 });
  const lace = new MeshStandardMaterial({ color: 0x422b1a, roughness: 0.95 });
  const group = new Group();
  group.name = "fieldingGlove";
  const thumb = side === "left" ? -1 : 1;
  function shell(u: number, v: number) {
    const azimuth = u * Math.PI * 2;
    // Swelling from wrist into a broad, rounded finger edge, with a cupped
    // face and non-symmetric thumb side.
    const width = 0.036 * (1 - v) + Math.sin(v * Math.PI) * 0.058;
    const thickness = 0.018 * (1 - v) + Math.sin(v * Math.PI) * 0.022;
    const y = v * 0.193;
    const x = Math.cos(azimuth) * width + thumb * Math.sin(v * Math.PI) * 0.014;
    const z = Math.sin(azimuth) * thickness + 0.015 * v + 0.02 * v * v;
    return new Vector3(x, y, z);
  }
  group.add(new Mesh(surface(18, 32, shell), leather));
  function thumbLobe(u: number, v: number) {
    const a = u * Math.PI * 2;
    const radius = Math.sin(v * Math.PI) * 0.034;
    return new Vector3(
      thumb * (0.025 + Math.sin(v * Math.PI * 0.72) * 0.059) + Math.cos(a) * radius,
      0.018 + v * 0.139,
      0.04 + Math.sin(a) * radius * 0.65,
    );
  }
  const thumbPad = new Mesh(surface(15, 24, thumbLobe), leather);
  thumbPad.name = "thumbPad";
  group.add(thumbPad);
  // Sewn outer edge and four stylized channels, following the glove shell.
  for (const u of [0.04, 0.17, 0.31, 0.44, 0.56, 0.81]) {
    group.add(
      line(
        Array.from({ length: 12 }, (_, j) => shell(u, 0.12 + j * 0.075)),
        0.0019,
        lace,
      ),
    );
  }
  for (const v of [0.08, 0.82]) {
    group.add(
      line(
        Array.from({ length: 24 }, (_, j) => shell(j / 23, v)),
        0.003,
        binding,
      ),
    );
  }
  group.quaternion.copy(handBasis(hand, side));
  return group;
}

/** +Y follows the fingers and +Z points out through the palm. */
export function handBasis(hand: Object3D, side: string) {
  const long = new Vector3();
  for (let digit = 2; digit <= 5; digit++) {
    const finger = hand.getObjectByName(side + "Finger" + digit + "_1");
    if (finger) long.add(finger.position);
  }
  long.normalize();
  const index = hand.getObjectByName(side + "Finger2_1");
  const little = hand.getObjectByName(side + "Finger5_1");
  if (index && little) {
    const across = index.position.clone().sub(little.position);
    across.addScaledVector(long, -across.dot(long)).normalize();
    const normal = long
      .clone()
      .cross(across)
      .multiplyScalar(side === "left" ? 1 : -1);
    return new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(long.clone().cross(normal), long, normal),
    );
  }
  return new Quaternion();
}

/** Contoured catcher pads and face cage carried by the anatomical skeleton. */
function catcherGear(actor: Object3D, umpire = false) {
  const material = new MeshStandardMaterial({ color: 0x242b34, roughness: 0.62, side: DoubleSide });
  const metal = new MeshStandardMaterial({ color: 0x434d55, metalness: 0.6, roughness: 0.35 });
  const chest = actor.getObjectByName("upperChest");
  if (chest && !umpire) {
    const protector = new Mesh(
      surface(15, 18, (u, v) => {
        const width = 0.145 * (1 - 0.26 * v);
        return new Vector3(
          (u - 0.5) * width * 2,
          0.16 - v * 0.39,
          0.162 + Math.sin(u * Math.PI) * 0.05 + Math.sin(v * Math.PI * 7) * 0.006,
        );
      }),
      material,
    );
    chest.add(protector);
  }
  if (!umpire)
    for (const side of ["left", "right"]) {
      const shin = actor.getObjectByName(side + "Shin");
      shin?.add(
        new Mesh(
          surface(
            12,
            16,
            (u, v) =>
              new Vector3((u - 0.5) * 0.13, -v * 0.37, 0.065 + Math.sin(u * Math.PI) * 0.035),
          ),
          material,
        ),
      );
    }
  const head = actor.getObjectByName("head");
  if (head) {
    const cage = new Group();
    cage.name = "faceGuard";
    head.add(cage);
    for (let i = 0; i < 5; i++) {
      const y = -0.055 + i * 0.033;
      cage.add(
        line(
          [
            new Vector3(-0.086, y, 0.09),
            new Vector3(-0.05, y, 0.163),
            new Vector3(0.05, y, 0.163),
            new Vector3(0.086, y, 0.09),
          ],
          0.004,
          metal,
        ),
      );
    }
    for (const x of [-0.084, 0.084]) {
      cage.add(
        line(
          [new Vector3(x, -0.074, 0.1), new Vector3(x, 0.018, 0.16), new Vector3(x, 0.095, 0.1)],
          0.004,
          metal,
        ),
      );
    }
  }
}

export function addEquipment(actor: Object3D, options: CharacterOptions): Object3D[] {
  const added: Object3D[] = [];
  const head = actor.getObjectByName("head");
  if (head) {
    const cap = headwear(
      options.role === "umpire" ? "#161d25" : options.color,
      ["batter", "runner", "catcher"].includes(options.role),
      options.handedness === "L" ? -1 : 1,
    );
    head.add(cap);
    added.push(cap);
  }
  const hand = options.handedness === "L" ? "left" : "right";
  const other = hand === "left" ? "right" : "left";
  if (options.role === "batter") {
    const bat = baseballBat();
    // The unscaled actor frame owns the bat. Both wrists grip this rigid
    // handle, so a player's body proportions cannot distort the barrel.
    actor.parent?.add(bat);
    added.push(bat);
  } else if (["fielder", "pitcher", "catcher"].includes(options.role)) {
    const gloveHand = actor.getObjectByName(other + "Hand");
    if (gloveHand) {
      const glove = fieldingGlove(gloveHand, other);
      gloveHand.add(glove);
      added.push(glove);
    }
  }
  if (options.role === "catcher" || options.role === "umpire") {
    const bones = ["upperChest", "leftShin", "rightShin", "head"].map((name) =>
      actor.getObjectByName(name),
    );
    const before = bones.map((bone) => bone?.children.length ?? 0);
    catcherGear(actor, options.role === "umpire");
    bones.forEach((bone, i) => added.push(...(bone?.children.slice(before[i]) ?? [])));
  }
  return added;
}
