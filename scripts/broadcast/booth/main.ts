/**
 * The photo booth: a few people and things of the 3D broadcast in fixed poses, in the real
 * ballpark with the real light, without a game. The same code gives the same picture every time.
 * Driven by `shoot.mjs`, which can run this page on an older version of `src` too, so it only
 * uses the few functions it needs.
 */
import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import { groundHeight } from "@blipit/scene3d/field/ground";
import { getMotionInfo, REST_SKELETON, solvePose } from "@blipit/scene3d/motion";
import type { Physique } from "@blipit/scene3d/motion/physique";
import type { MotionName, MotionParams } from "@blipit/scene3d/motion/types";
import { createBallpark } from "@blipit/scene3d/renderer/ballpark";
import { loadCharacterLibrary } from "@blipit/scene3d/renderer/characters";
import { loadFilm } from "@blipit/scene3d/renderer/finish/filmCurve";
import { focusFor } from "@blipit/scene3d/renderer/finish/focus";
import { PictureFinish } from "@blipit/scene3d/renderer/finish/PictureFinish";
import type { Ballpark, CharacterLibrary, CharacterSpec } from "@blipit/scene3d/renderer/types";
import { handPoint, sampleActor } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import {
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";

type Point = readonly [x: number, y: number, z: number];

interface Person {
  motion: MotionName;
  /** Seconds into the motion, or one of its moments, such as the release of the ball. */
  at: number | "release" | "catch";
  params?: Partial<MotionParams>;
  throws?: "L" | "R";
  /** Where they stand, and which way they face in radians. 0 is from the mound to the plate. */
  spot: readonly [x: number, z: number];
  yaw: number;
  build: Physique;
  home: boolean;
  head: CharacterSpec["head"];
  glove: CharacterSpec["glove"];
  name: string;
  number: string;
}

/** Around a person: degrees from the way they face, metres away, and the heights of lens and aim. */
interface Around {
  angle: number;
  metres: number;
  height: number;
  aim: number;
}

interface Picture {
  title: string;
  fov: number;
  person?: Person;
  camera: Around | { from: Point; to: Point };
  /** Look at a hand instead of the middle of the body. */
  hand?: "glove" | "throwing";
  /** A ball in the glove. */
  ball?: boolean;
}

const AVERAGE: Physique = { height: 1, heavy: 0.1, lean: 0.1, power: 0.4 };
const HEAVY: Physique = { height: 1.03, heavy: 0.6, lean: 0, power: 0.6 };
const LEAN: Physique = { height: 0.98, heavy: 0, lean: 0.6, power: 0.2 };

const BATTER: Person = {
  motion: "bat_stance",
  at: 0.4,
  spot: [-0.95, 0],
  yaw: Math.PI / 2,
  build: HEAVY,
  home: true,
  head: "helmet",
  glove: "none",
  name: "RIVERA",
  number: "27",
};
const FIELDER: Person = {
  motion: "field_shuffle",
  at: 0.45,
  params: { slide: { x: 1.6, z: 0.2, yaw: 0, seconds: 1 } },
  spot: [-9.5, -36],
  yaw: 0,
  build: LEAN,
  home: true,
  head: "cap",
  glove: "field",
  name: "OKAFOR",
  number: "6",
};

const PICTURES: Record<string, Picture> = {
  batter: {
    title: "Batter in the stance",
    person: BATTER,
    camera: { angle: 25, metres: 6, height: 1.5, aim: 1 },
    fov: 26,
  },
  pitcher: {
    title: "Pitcher letting go of the ball",
    person: {
      motion: "pitch_windup",
      at: "release",
      throws: "L",
      spot: [0, -18.4],
      yaw: 0,
      build: AVERAGE,
      home: false,
      head: "cap",
      glove: "field",
      name: "VANCE",
      number: "41",
    },
    camera: { angle: 40, metres: 6.5, height: 1.4, aim: 0.95 },
    fov: 28,
  },
  catcher: {
    title: "Catcher in the crouch",
    person: {
      motion: "catcher_crouch",
      at: 0.4,
      spot: [0, 1.75],
      yaw: Math.PI,
      build: HEAVY,
      home: false,
      head: "mask",
      glove: "mitt",
      name: "DELGADO",
      number: "13",
    },
    camera: { angle: 30, metres: 5, height: 1.2, aim: 0.65 },
    fov: 22,
  },
  fielder: {
    title: "Fielder stepping sideways",
    person: FIELDER,
    camera: { angle: 20, metres: 6, height: 1.4, aim: 0.8 },
    fov: 26,
  },
  behind: {
    title: "Standing player from behind",
    person: { ...FIELDER, motion: "stand", at: 0.4, params: {}, build: HEAVY },
    camera: { angle: 160, metres: 6, height: 1.4, aim: 0.95 },
    fov: 25,
  },
  hands: {
    title: "Hands on the bat",
    person: BATTER,
    camera: { angle: 50, metres: 1.6, height: 1.55, aim: 0 },
    hand: "throwing",
    fov: 22,
  },
  glove: {
    title: "Ball in the glove",
    person: { ...FIELDER, motion: "field_catch_chest", at: "catch", params: {} },
    camera: { angle: 25, metres: 1.8, height: 1.5, aim: 0 },
    hand: "glove",
    ball: true,
    fov: 24,
  },
  park: {
    title: "Ballpark from the main TV camera",
    camera: { from: [0, 21.5, 44], to: [0, 0, -52] },
    fov: 44,
  },
  logos: {
    title: "Logos beside home plate",
    camera: { from: [0, 17.5, 35.4], to: [0, 0, -5] },
    fov: 32,
  },
  logoFromSeat: {
    title: "The home team's logo from the first-base seats",
    camera: { from: [21, 4.4, 9], to: [9, 0, -3] },
    fov: 40,
  },
  scoreboard: {
    title: "Scoreboard",
    camera: { from: [10, 4, 0], to: [-40, 12, -125] },
    fov: 26,
  },
  fans: {
    title: "Fans in their seats",
    camera: { from: [4, 3.2, 8], to: [9, 3.6, 24] },
    fov: 24,
  },
};

const AWAY = { primary: "#1f4e8c", secondary: "#f2b632", abbreviation: "HAR", home: false };
const HOME = { primary: "#a3262e", secondary: "#f4efe4", abbreviation: "OAK", home: true };
const [WIDTH, HEIGHT] = [960, 540];
/** Seconds of crowd before the picture, by when everybody sits. */
const SETTLED = 10;

const renderer = new WebGLRenderer({ preserveDrawingBuffer: true });
renderer.setSize(WIDTH, HEIGHT);
document.body.append(renderer.domElement);
loadFilm(renderer);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;

const scene = new Scene();
let park: Ballpark;
let library: CharacterLibrary;
let finish: PictureFinish | null;
let clock = 0;

const trackOf = (person: Person): ActorTrack => {
  const { motion, at, spot, yaw, build, head, glove, throws = "R" } = person;
  const params: MotionParams = { side: throws, style: 0.5, ...person.params };
  const { duration, markers } = getMotionInfo(motion, params);
  const offset = typeof at === "number" ? at : markers[at];
  if (offset === undefined) throw new Error(`${motion} has no moment called ${at}`);
  return {
    role: "batter",
    team: person.home ? 1 : 0,
    playerId: person.name,
    physique: build,
    throws,
    path: [{ t: 0, at: spot, yaw }],
    segments: [{ t0: 0, t1: Math.max(1, duration), motion, offset, params }],
    reaches: [],
    equipment: { head, glove, ...(motion === "bat_stance" && { batUntil: Infinity }) },
    visible: [0, 100],
  };
};

/** Puts someone in the scene the way the game does. */
const place = (person: Person) => {
  const track = trackOf(person);
  const { pose, root, scale } = sampleActor(track, 0);
  const character = library.create({
    id: person.name,
    kind: "player",
    physique: person.build,
    look: person.home ? HOME : AWAY,
    jerseyName: person.name,
    jerseyNumber: person.number,
    head: person.head,
    glove: person.glove,
    throws: track.throws,
    catcherGear: person.glove === "mitt",
  });
  const { object } = character;
  object.position.set(root.at[0], groundHeight(...root.at), root.at[1]);
  object.rotation.y = root.yaw;
  object.scale.setScalar(scale);
  character.setDistance(1);
  character.applyPose(solvePose(pose, REST_SKELETON));
  character.setBat(pose.batDir, "l");
  scene.add(object);
  return { track, character };
};

const aimCamera = ({ camera: view, person, hand, fov }: Picture, track: ActorTrack | null) => {
  const camera = new PerspectiveCamera(fov, WIDTH / HEIGHT, 0.3, 900);
  if ("from" in view) {
    camera.position.set(...view.from);
    camera.lookAt(...view.to);
    camera.updateMatrixWorld();
    return { camera, metres: new Vector3(...view.from).distanceTo(new Vector3(...view.to)) };
  }
  const { spot, yaw } = person!;
  const ground = groundHeight(...spot);
  const target = hand
    ? new Vector3(...handPoint(track!, 0, hand))
    : new Vector3(spot[0], ground + view.aim, spot[1]);
  const angle = yaw + (view.angle * Math.PI) / 180;
  camera.position.set(
    target.x + Math.sin(angle) * view.metres,
    ground + view.height,
    target.z + Math.cos(angle) * view.metres,
  );
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return { camera, metres: camera.position.distanceTo(target) };
};

/** A small copy of what is on the canvas now. */
const shrink = (): Uint8ClampedArray => {
  const small = new OffscreenCanvas(WIDTH / 6, HEIGHT / 6);
  const paper = small.getContext("2d")!;
  paper.drawImage(renderer.domElement, 0, 0, small.width, small.height);
  return paper.getImageData(0, 0, small.width, small.height).data;
};
/** The scene drawn plainly, to tell whether something shows at all. */
const glance = (camera: PerspectiveCamera): Uint8ClampedArray => {
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
  return shrink();
};
/** Share of the pixels that are clearly different. */
const difference = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
  let count = 0;
  for (let i = 0; i < a.length; i += 4)
    if ([0, 1, 2].some((n) => Math.abs(a[i + n] - b[i + n]) > 16)) count++;
  return count / (a.length / 4);
};
/** The same view with everything too far away to see but the sky, which has no distance. */
const skyOnly = (camera: PerspectiveCamera): PerspectiveCamera => {
  const near = camera.clone();
  near.far = near.near * 1.01;
  near.updateProjectionMatrix();
  return near;
};
const unseen = <T>(object: Object3D, look: () => T): T => {
  object.visible = false;
  const result = look();
  object.visible = true;
  return result;
};
/** The player, or in a picture of the park everything but the sky, fills at least this much. */
const LEAST_SHOWN = 0.03;

const booth = {
  titles: Object.fromEntries(Object.entries(PICTURES).map(([name, { title }]) => [name, title])),

  async open(): Promise<void> {
    [park, library] = await Promise.all([
      createBallpark({
        scene,
        renderer,
        quality: "high",
        timeOfDay: "day",
        teams: [AWAY, HOME],
        identity: "photo booth",
        baseUrl: "/",
      }),
      loadCharacterLibrary({ quality: "high", baseUrl: "/" }),
    ]);
    finish = PictureFinish.create(renderer, "high");
    park.setReducedMotion(true);
    park.setScoreboard({
      away: "Harborview Herons",
      home: "Oakmont Badgers",
      score: [3, 4],
      inning: 7,
      half: 1,
      balls: 2,
      strikes: 1,
      outs: 1,
      // Without these the big screen only says welcome.
      stats: {
        runs: [
          [0, 1, 0, 0, 2, 0, 0],
          [2, 0, 0, 1, 0, 1],
        ],
        hits: [7, 8],
        homers: [1, 1],
        strikeouts: [5, 6],
        batter: { id: BATTER.name, name: "Marco Rivera", today: "2-for-3, HR, 2 RBI" },
        pitcher: { name: "Theo Vance", pitches: 88, strikeouts: 5 },
        scoringPosition: false,
        final: false,
      },
    });
  },

  /** Draws one picture. `problem` says what is missing from it, if anything. */
  shoot(name: string): { image: string; problem: string | null } {
    const picture = PICTURES[name];
    const placed = picture.person ? place(picture.person) : null;
    let ball: Mesh | null = null;
    try {
      if (picture.ball) {
        ball = new Mesh(
          new SphereGeometry(BALL_RADIUS, 20, 14),
          new MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 }),
        );
        ball.position.set(...handPoint(placed!.track, 0, "glove"));
        scene.add(ball);
      }
      const { camera, metres } = aimCamera(picture, placed?.track ?? null);
      // The crowd takes its places step by step, as in a game.
      while (clock < SETTLED) park.update((clock += 0.1), 0.1, camera);
      park.update(clock, 0, camera);

      const seen = glance(camera);
      const without = placed
        ? unseen(placed.character.object, () => glance(camera))
        : glance(skyOnly(camera));
      const shown = difference(seen, without);

      if (finish) finish.render({ scene, camera, focus: focusFor(metres, picture.fov), dt: 0 });
      else renderer.render(scene, camera);
      const image = renderer.domElement.toDataURL("image/png");
      const finished = shrink();
      const oneColor = finished.map((_, i) => finished[i % 4]);
      let problem: string | null = null;
      if (difference(finished, oneColor) < LEAST_SHOWN) problem = "the picture is blank";
      else if (shown < LEAST_SHOWN)
        problem = placed ? "the player does not show" : "there is nothing in it but sky";
      return { image, problem };
    } finally {
      if (ball) scene.remove(ball);
      if (placed) {
        scene.remove(placed.character.object);
        placed.character.dispose();
      }
    }
  },
};

declare global {
  interface Window {
    booth: typeof booth;
  }
}
window.booth = booth;
