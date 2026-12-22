import { REST_SKELETON, sampleMotion, solvePose } from "@feat/broadcast/motion";
import type { MotionName } from "@feat/broadcast/motion/types";
import {
  ACESFilmicToneMapping,
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";

import type { TeamColors } from "@storage/types";

import { loadCharacterLibrary } from "./characters";
import { createIdentity } from "./characters/identity";
import type { Character, CharacterLibrary, CharacterSpec, DrawLogos, TeamLook } from "./types";

export interface UniformTeam {
  colors: TeamColors;
  abbreviation: string;
  /** Last name on the back. */
  player: string;
  /** What the logo is drawn from. */
  logo: NonNullable<TeamLook["logo"]>;
}

interface Model {
  motion: MotionName;
  /** Metres to the side, and which way they face in radians. */
  x: number;
  yaw: number;
  spec: Pick<CharacterSpec, "id" | "head" | "glove" | "throws" | "jerseyNumber">;
  home: boolean;
}

/** A fielder in the home whites, and a batter in the road uniform. */
const MODELS: readonly Model[] = [
  {
    motion: "stand",
    x: -0.62,
    yaw: 0.25,
    home: true,
    spec: { id: "uniform-2", head: "cap", glove: "field", throws: "R", jerseyNumber: "24" },
  },
  {
    motion: "bat_rest",
    x: 0.62,
    yaw: -0.25,
    home: false,
    spec: { id: "uniform-6", head: "helmet", glove: "none", throws: "R", jerseyNumber: "24" },
  },
];
const SKY = "#a9c3d6";
const GRASS = "#5d8344";

/** Two players in a team's uniforms. Draws only when something changed, to spare the battery. */
export class UniformScene {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(20, 1, 0.1, 100);
  private readonly stands: readonly Group[];
  private cast: Character[] = [];
  private turned = 0;
  private frame = 0;

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly library: CharacterLibrary,
  ) {
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    this.scene.background = new Color(SKY);
    this.scene.fog = new Fog(SKY, 12, 45);
    const sun = new DirectionalLight("#fff2dc", 3);
    sun.position.set(3, 7, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
    const grass = new Mesh(new CircleGeometry(60, 48), new MeshStandardMaterial({ color: GRASS }));
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    this.stands = MODELS.map(({ x }) => {
      const stand = new Group();
      stand.position.x = x;
      return stand;
    });
    this.scene.add(new HemisphereLight("#dfeaff", "#6a6048", 1.6), sun, grass, ...this.stands);
  }

  static async create(
    canvas: HTMLCanvasElement,
    baseUrl: string,
    signal: AbortSignal,
    drawLogos: DrawLogos,
  ): Promise<UniformScene> {
    let scene: UniformScene | null = null;
    const library = await loadCharacterLibrary({
      quality: "medium",
      baseUrl,
      signal,
      drawLogos,
      onLogo: () => scene?.draw(),
      faces: MODELS.map(({ spec }) => createIdentity({ ...spec, kind: "player" }).face),
    });
    try {
      signal.throwIfAborted();
      scene = new UniformScene(new WebGLRenderer({ canvas, antialias: true }), library);
      return scene;
    } catch (error) {
      library.dispose();
      throw error;
    }
  }

  dress({ colors, abbreviation, player, logo }: UniformTeam): void {
    this.cast.forEach((character) => character.dispose());
    this.cast = MODELS.map(({ motion, spec, home }, i) => {
      const character = this.library.create({
        ...spec,
        kind: "player",
        look: { ...colors, home, abbreviation, logo },
        jerseyName: player,
        catcherGear: false,
      });
      const pose = sampleMotion(motion, 0, { side: spec.throws, style: 0.5 });
      character.setDistance(4);
      character.applyPose(solvePose(pose, REST_SKELETON));
      character.setBat(pose.batDir);
      this.stands[i].add(character.object);
      return character;
    });
    this.draw();
  }

  /** Turns both players on the spot, in radians. */
  turn(angle: number): void {
    this.turned = angle;
    this.draw();
  }

  resize(width: number, height: number): void {
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    const { camera } = this;
    camera.aspect = width / height;
    // Far enough back for both players to fit, whatever the shape of the picture.
    const back = Math.max(5.9, 6.6 / camera.aspect);
    camera.position.set(0, 1.35, back);
    camera.lookAt(0, 0.98, 0);
    camera.updateProjectionMatrix();
    this.draw();
  }

  private draw(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.stands.forEach((stand, i) => (stand.rotation.y = MODELS[i].yaw + this.turned));
      this.renderer.render(this.scene, this.camera);
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.library.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
