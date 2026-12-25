/** Poses the broadcast's own player models, one requested frame at a time. Driven by `shoot.mjs`. */
import { travel } from "@blipit/broadcast/timeline/route";
import {
  applyFootwork,
  blendPoses,
  getMotionInfo,
  planIdle,
  planMotionSteps,
  REST_SKELETON,
  sampleMotion,
  solvePose,
  turnSeconds,
} from "@blipit/scene3d/motion";
import type { MotionName, MotionParams } from "@blipit/scene3d/motion/types";
import { loadCharacterLibrary } from "@blipit/scene3d/renderer/characters";
import type {
  Character,
  CharacterLibrary,
  CharacterSpec,
  FaceCue,
} from "@blipit/scene3d/renderer/types";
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
  /** Turning on the spot by this many degrees and into this motion; `t` runs over the turn. */
  turn?: { degrees: number; into: MotionName };
  /** Seeds the look; the same id is the same player. */
  id: string;
  spec?: Partial<CharacterSpec>;
  /** What the face shows, for close-ups. */
  face?: FaceCue;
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

const poseOf = ({ motion, t, params, turn }: Placed) => {
  const own: MotionParams = params ?? { side: "R" };
  const now = sampleMotion(motion, t, own);
  if (!turn) return { pose: now, turned: 0 };
  const angle = (turn.degrees * Math.PI) / 180;
  const quarter = turn.into === motion ? 0 : Math.PI / 2;
  const progress = Math.min(1, t / turnSeconds(Math.abs(angle) + quarter));
  const eased = progress * progress * (3 - 2 * progress);
  const after = sampleMotion(turn.into, 0, own);
  const work = { before: now, after, turn: angle, turned: angle * eased, progress };
  return { pose: applyFootwork(blendPoses(now, after, eased), work), turned: angle * eased };
};

const draw = (shot: Shot, width: number, height: number): void => {
  const camera = new PerspectiveCamera(shot.fov, width / height, 0.1, 500);
  camera.position.set(...shot.from);
  camera.lookAt(...shot.to);
  for (const { object } of cast.values()) object.visible = false;
  for (const placed of shot.actors) {
    const character = player(placed);
    const { pose, turned } = poseOf(placed);
    character.object.visible = true;
    character.object.position.set(placed.x ?? 0, 0, placed.z ?? 0);
    character.object.rotation.y = (placed.yaw ?? 0) + turned;
    character.setDistance(4);
    character.applyPose(solvePose(pose, REST_SKELETON));
    character.setBat(pose.batDir, placed.params?.side === "L" ? "r" : "l");
    if (placed.face) character.setFace?.(placed.face);
  }
  renderer.setSize(width, height);
  renderer.render(scene, camera);
};

interface Journey {
  motion: "walk" | "jog" | "run";
  metres: number;
  seconds: number;
  carry: boolean;
}

/** Distance covered along a straight route planned the way the timeline plans it. */
const progressOf = ({ metres, seconds, carry }: Journey): ((t: number) => number) => {
  const route = travel(
    [
      [0, 0],
      [0, metres],
    ],
    { t0: 0, t1: seconds, carry },
  );
  const keys = [{ t: 0, at: [0, 0] as const }, ...(route?.keys ?? [])];
  return (t) => {
    const i = keys.findIndex((key) => key.t >= t);
    if (i < 0) return metres;
    if (i === 0) return 0;
    const [a, b] = [keys[i - 1], keys[i]];
    return a.at[1] + ((b.at[1] - a.at[1]) * (t - a.t)) / (b.t - a.t);
  };
};

const api = {
  open: async (): Promise<void> => {
    library = await loadCharacterLibrary({ quality: "high", baseUrl: "/" });
  },
  infoOf: getMotionInfo,
  hipsAt: (name: MotionName, t: number): number => sampleMotion(name, t, { side: "R" }).pelvis[2],
  planIdle,
  runFrame: (journey: Journey, t: number, w: number, h: number): string => {
    const distanceAt = progressOf(journey);
    const footfalls = planMotionSteps(journey.motion, distanceAt, 0, journey.seconds);
    const z = distanceAt(t);
    const params: MotionParams = { side: "R", style: 0.5, travelled: z, footfalls };
    const spec = { head: "helmet", glove: "none" } as const;
    return api.frame(
      {
        actors: [{ motion: journey.motion, t, params, id: "runner", z, spec }],
        from: [8, 1.5, z + 2],
        to: [0, 0.95, z],
        fov: 19,
      },
      w,
      h,
    );
  },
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
