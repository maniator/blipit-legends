/**
 * Browser half of the motion contact sheets: a plain articulated figure driven by the real
 * solver. Bundled by contact-sheet.mjs; never part of the app.
 */
import {
  AmbientLight,
  BoxGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  GridHelper,
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";

import {
  ballPoint,
  getMotionInfo,
  getMotionPoint,
  REST_SKELETON,
  sampleMotion,
  solvePose,
} from "../../../src/features/broadcast/motion";
import { BAT, GRIP, REST_HANDS } from "../../../src/features/broadcast/motion/skeleton";
import type {
  BodyPose,
  BoneName,
  MotionName,
  MotionParams,
} from "../../../src/features/broadcast/motion/types";

type View = "front" | "back" | "left" | "right" | "top" | "corner";
export interface SheetOptions {
  motion: MotionName;
  params: MotionParams;
  times: number[];
  views: View[];
  /** Metres shown across and up one cell. */
  span: number;
  cell: [number, number];
  follow: boolean;
  glove: boolean;
}

const material = (color: string) => new MeshStandardMaterial({ color, roughness: 0.8 });
const PALETTE = {
  skin: material("#c98d68"),
  jersey: material("#f1f1ee"),
  sleeveL: material("#2f6fd0"),
  sleeveR: material("#d0402f"),
  pantsL: material("#b9c6de"),
  pantsR: material("#dfc0ba"),
  shoe: material("#222222"),
  cap: material("#1d2c55"),
  glove: material("#7a4a22"),
  bat: material("#d9b06a"),
  ball: material("#33dd44"),
};

const v = (p: readonly number[]) => new Vector3(p[0], p[1], p[2]);
const restAt = (bone: BoneName) => v(REST_SKELETON.bones[bone].position);

const limb = (from: Vector3, to: Vector3, r0: number, r1: number, mat: MeshStandardMaterial) => {
  const group = new Group();
  const line = to.clone().sub(from);
  const shaft = new Mesh(new CylinderGeometry(r1, r0, line.length(), 14), mat);
  shaft.position.copy(line).multiplyScalar(0.5);
  shaft.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), line.clone().normalize());
  const a = new Mesh(new SphereGeometry(r0, 14, 10), mat);
  const b = new Mesh(new SphereGeometry(r1, 14, 10), mat);
  b.position.copy(line);
  group.add(shaft, a, b);
  return group;
};
const blob = (size: number[], at: number[], mat: MeshStandardMaterial) => {
  const mesh = new Mesh(new SphereGeometry(1, 20, 14), mat);
  mesh.scale.set(size[0], size[1], size[2]);
  mesh.position.set(at[0], at[1], at[2]);
  return mesh;
};

const buildFigure = (gloveSide: "l" | "r" | null) => {
  const nodes = {} as Record<BoneName, Group>;
  for (const [name, { parent, position }] of Object.entries(REST_SKELETON.bones)) {
    const node = new Group();
    node.position.copy(v(position));
    if (parent) {
      node.position.sub(restAt(parent));
      nodes[parent].add(node);
    }
    nodes[name as BoneName] = node;
  }
  const P = PALETTE;
  nodes.pelvis.add(blob([0.17, 0.12, 0.12], [0, 0.0, -0.01], P.pantsL));
  nodes.spine_01.add(blob([0.155, 0.12, 0.11], [0, 0.02, 0.02], P.jersey));
  nodes.spine_02.add(blob([0.165, 0.13, 0.115], [0, 0.04, 0.02], P.jersey));
  nodes.spine_03.add(blob([0.19, 0.19, 0.125], [0, 0.14, 0.03], P.jersey));
  nodes.neck_01.add(
    limb(new Vector3(), restAt("head").sub(restAt("neck_01")), 0.06, 0.055, P.skin),
  );
  nodes.head.add(blob([0.078, 0.115, 0.1], [0, 0.07, 0.02], P.skin));
  nodes.head.add(blob([0.086, 0.075, 0.108], [0, 0.125, 0.01], P.cap));
  const bill = new Mesh(new BoxGeometry(0.13, 0.012, 0.09), P.cap);
  bill.position.set(0, 0.105, 0.15);
  nodes.head.add(bill);
  nodes.head.add(blob([0.014, 0.02, 0.02], [0, 0.055, 0.12], P.skin));
  for (const s of ["l", "r"] as const) {
    const sleeve = s === "l" ? P.sleeveL : P.sleeveR;
    const pants = s === "l" ? P.pantsL : P.pantsR;
    const seg = (a: BoneName, b: BoneName, r0: number, r1: number, m: MeshStandardMaterial) =>
      nodes[a].add(limb(new Vector3(), restAt(b).sub(restAt(a)), r0, r1, m));
    seg(`clavicle_${s}`, `upperarm_${s}`, 0.05, 0.068, P.jersey);
    seg(`upperarm_${s}`, `lowerarm_${s}`, 0.06, 0.045, sleeve);
    seg(`lowerarm_${s}`, `hand_${s}`, 0.045, 0.03, P.skin);
    seg(`hand_${s}`, `fingers_${s}`, 0.03, 0.036, P.skin);
    seg(`hand_${s}`, `thumb_${s}`, 0.022, 0.018, P.skin);
    const dir = v(REST_HANDS[s].direction);
    nodes[`fingers_${s}`].add(
      limb(new Vector3(), dir.clone().multiplyScalar(0.08), 0.034, 0.02, P.skin),
    );
    seg(`thigh_${s}`, `calf_${s}`, 0.088, 0.06, pants);
    seg(`calf_${s}`, `foot_${s}`, 0.06, 0.04, pants);
    nodes[`foot_${s}`].add(blob([0.045, 0.045, 0.13], [0, -0.045, 0.05], P.shoe));
    nodes[`ball_${s}`].add(blob([0.045, 0.026, 0.07], [0, 0, 0.03], P.shoe));
  }
  if (gloveSide) {
    const { direction, palm } = REST_HANDS[gloveSide];
    const center = v(direction).multiplyScalar(0.13).addScaledVector(v(palm), 0.02);
    const pad = new Mesh(new CapsuleGeometry(0.095, 0.05, 6, 14), P.glove);
    pad.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), v(palm));
    pad.scale.z = 0.5;
    pad.position.copy(center);
    nodes[`hand_${gloveSide}`].add(pad);
  }
  return nodes;
};

const applyPose = (nodes: Record<BoneName, Group>, pose: BodyPose) => {
  const solved = solvePose(pose, REST_SKELETON);
  nodes.pelvis.position.copy(v(solved.pelvisPosition));
  for (const [bone, q] of Object.entries(solved.rotations)) {
    nodes[bone as BoneName].quaternion.set(q[0], q[1], q[2], q[3]);
  }
};

const VIEW_DIRECTION: Record<View, [number, number, number]> = {
  front: [0, 0.12, 1],
  back: [0, 0.12, -1],
  left: [1, 0.12, 0],
  right: [-1, 0.12, 0],
  top: [0, 1, 0.001],
  corner: [-0.75, 0.4, 0.85],
};

export const renderSheet = (options: SheetOptions): string => {
  const { motion, params, times, views, span, cell, follow, glove } = options;
  const [w, h] = cell;
  const canvas = document.createElement("canvas");
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w * times.length, h * views.length, false);
  renderer.setScissorTest(true);
  const scene = new Scene();
  scene.background = new Color("#8fa58a");
  const grid = new GridHelper(20, 40, "#334433", "#6e8468");
  scene.add(grid, new AmbientLight("#ffffff", 1.4));
  const sun = new DirectionalLight("#ffffff", 2.4);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const nodes = buildFigure(glove ? (params.side === "R" ? "l" : "r") : null);
  scene.add(nodes.pelvis);
  const bat = new Group();
  bat.add(limb(new Vector3(0, BAT.knob, 0), new Vector3(0, 0.3, 0), 0.016, 0.017, PALETTE.bat));
  const barrel = limb(new Vector3(), new Vector3(0, 0.45, 0), 0.02, 0.033, PALETTE.bat);
  barrel.position.y = BAT.barrelEnd - 0.45;
  bat.add(barrel);
  scene.add(bat);
  const ball = new Mesh(new SphereGeometry(0.037, 14, 10), PALETTE.ball);
  scene.add(ball);
  const aspect = h / w;
  const camera = new OrthographicCamera(
    -span / 2,
    span / 2,
    (span / 2) * aspect,
    (-span / 2) * aspect,
    0.1,
    60,
  );
  const { markers } = getMotionInfo(motion);
  times.forEach((t, column) => {
    const pose = sampleMotion(motion, t, params);
    applyPose(nodes, pose);
    bat.visible = pose.batDir !== null;
    if (pose.batDir) {
      const leftHanded = params.side === "L";
      const [wrist, dir, palm] = leftHanded
        ? [pose.handR, pose.handDirR, pose.palmR]
        : [pose.handL, pose.handDirL, pose.palmL];
      const right = motion === "bat_walk";
      const hold = right ? [pose.handR, pose.handDirR, pose.palmR] : [wrist, dir, palm];
      bat.position
        .copy(v(hold[0]))
        .addScaledVector(v(hold[1]), GRIP.along)
        .addScaledVector(v(hold[2]), GRIP.out);
      bat.quaternion.copy(
        new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), v(pose.batDir).normalize()),
      );
    }
    // The ball is shown in the hand before a release and in the glove after a catch.
    ball.visible = true;
    const { release, catch: caught, contact } = markers;
    if (params.target) ball.position.copy(v(params.target));
    else if (release !== undefined && t <= release + 1e-6) {
      ball.position.copy(v(ballPoint(pose, "throwing", params.side)));
    } else if (caught !== undefined && t >= caught - 1e-6) {
      ball.position.copy(v(ballPoint(pose, "glove", params.side)));
    } else if (contact !== undefined) {
      ball.position.copy(v(getMotionPoint(motion, "contact", params) ?? [0, -1, 0]));
    } else ball.visible = false;
    const focus = follow
      ? new Vector3(pose.pelvis[0], 0.9, pose.pelvis[2])
      : new Vector3(0, 0.9, 0);
    views.forEach((view, row) => {
      const center = focus.clone();
      center.y = span * aspect * 0.5 - 0.12;
      camera.position.copy(center).addScaledVector(new Vector3(...VIEW_DIRECTION[view]), 20);
      camera.lookAt(center);
      const y = h * (views.length - 1 - row);
      renderer.setViewport(w * column, y, w, h);
      renderer.setScissor(w * column, y, w, h);
      renderer.render(scene, camera);
    });
  });
  const sheet = document.createElement("canvas");
  sheet.width = canvas.width;
  sheet.height = canvas.height;
  const ctx = sheet.getContext("2d") as CanvasRenderingContext2D;
  ctx.drawImage(canvas, 0, 0);
  ctx.font = "bold 15px sans-serif";
  ctx.fillStyle = "#ffffff";
  times.forEach((t, column) => {
    const mark = Object.entries(markers).find(([, at]) => Math.abs(at - t) < 0.004)?.[0] ?? "";
    ctx.fillText(`${t.toFixed(2)} ${mark}`, column * w + 6, 18);
  });
  views.forEach((view, row) =>
    ctx.fillText(row === 0 ? `${motion}` : view, 6, row * h + (row ? 18 : 36)),
  );
  renderer.dispose();
  renderer.forceContextLoss();
  return sheet.toDataURL("image/jpeg", 0.9);
};

export const infoOf = (motion: MotionName) => getMotionInfo(motion);
