/** Poses the broadcast's own player models, one requested frame at a time. Driven by `shoot.mjs`. */
import {
  getMotionInfo,
  planIdle,
  REST_SKELETON,
  sampleMotion,
  solvePose,
} from "@feat/broadcast/motion";
import type { MotionName, MotionParams } from "@feat/broadcast/motion/types";
import { loadCharacterLibrary } from "@feat/broadcast/renderer/characters";
import type { Character, CharacterLibrary, CharacterSpec } from "@feat/broadcast/renderer/types";
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  GridHelper,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";

/** One player in the picture. */
export interface Placed {
  motion: MotionName;
  t: number;
  params?: MotionParams;
  x?: number;
  z?: number;
  yaw?: number;
  /** Seeds the look; the same id is the same player. */
  id: string;
  spec?: Partial<CharacterSpec>;
}
export interface Shot {
  actors: Placed[];
  from: [number, number, number];
  to: [number, number, number];
  fov: number;
}

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;

const scene = new Scene();
scene.background = new Color("#9fb4c4");
scene.add(new HemisphereLight("#dfeaff", "#6a6048", 1.6));
const sun = new DirectionalLight("#fff2dc", 3);
sun.position.set(5, 9, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
scene.add(sun);
const ground = new Mesh(
  new PlaneGeometry(200, 200),
  new MeshStandardMaterial({ color: "#6f8f4e" }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
const grid = new GridHelper(200, 200, "#4f6b38", "#5f7d44");
grid.position.y = 0.002;
scene.add(ground, grid);

let library: CharacterLibrary;
const cast = new Map<string, Character>();
const player = ({ id, spec }: Placed): Character => {
  const key = `${id}:${JSON.stringify(spec ?? {})}`;
  let found = cast.get(key);
  if (!found) {
    found = library.create({
      id,
      kind: "player",
      look: { primary: "#1f4e8c", secondary: "#f2b632", abbreviation: "HAR", home: true },
      jerseyName: "PLAYER",
      jerseyNumber: "24",
      head: "cap",
      glove: "field",
      throws: "R",
      catcherGear: false,
      ...spec,
    });
    scene.add(found.object);
    cast.set(key, found);
  }
  return found;
};

const draw = (shot: Shot, width: number, height: number): void => {
  const camera = new PerspectiveCamera(shot.fov, width / height, 0.1, 500);
  camera.position.set(...shot.from);
  camera.lookAt(...shot.to);
  for (const { object } of cast.values()) object.visible = false;
  for (const placed of shot.actors) {
    const character = player(placed);
    const pose = sampleMotion(placed.motion, placed.t, placed.params);
    character.object.visible = true;
    character.object.position.set(placed.x ?? 0, 0, placed.z ?? 0);
    character.object.rotation.y = placed.yaw ?? 0;
    character.setDistance(4);
    character.applyPose(solvePose(pose, REST_SKELETON));
    character.setBat(pose.batDir);
  }
  renderer.setSize(width, height);
  renderer.render(scene, camera);
};

const api = {
  open: async (): Promise<void> => {
    library = await loadCharacterLibrary({ quality: "high", baseUrl: "/" });
  },
  infoOf: getMotionInfo,
  planIdle,
  /** Many shots tiled into one image. */
  sheet: (
    shots: { shot: Shot; label: string }[],
    columns: number,
    w: number,
    h: number,
  ): string => {
    const canvas = document.createElement("canvas");
    canvas.width = columns * w;
    canvas.height = Math.ceil(shots.length / columns) * h;
    const pen = canvas.getContext("2d")!;
    pen.font = "13px sans-serif";
    shots.forEach(({ shot, label }, i) => {
      const [x, y] = [(i % columns) * w, Math.floor(i / columns) * h];
      draw(shot, w, h);
      pen.drawImage(renderer.domElement, x, y);
      pen.fillText(label, x + 5, y + 15);
    });
    return canvas.toDataURL("image/jpeg", 0.9);
  },
  frame: (shot: Shot, w: number, h: number): string => {
    draw(shot, w, h);
    return renderer.domElement.toDataURL("image/jpeg", 0.92);
  },
};

declare global {
  interface Window {
    models: typeof api;
  }
}
window.models = api;
