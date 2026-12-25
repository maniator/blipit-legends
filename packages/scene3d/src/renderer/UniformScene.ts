import type { PlayerLook, TeamColors } from "@blipit/league";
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

import { REST_SKELETON, sampleMotion, solvePose } from "../motion";
import { shapeOf } from "../motion/physique";
import { loadCharacterLibrary } from "./characters";
import { Casting } from "./characters/casting";
import type { Character, CharacterLibrary, DrawLogos, TeamLook } from "./types";

export interface UniformTeam {
  colors: TeamColors;
  abbreviation: string;
  /** What the logo is drawn from. */
  logo: NonNullable<TeamLook["logo"]>;
}

/** Somebody who wears the uniform. */
export interface UniformPlayer {
  id: string;
  /** On the back. */
  lastName: string;
  number: string;
  /** Saved with the player. Without it, it comes from the id. */
  look?: PlayerLook;
  /** What they are shown with: a glove, a catcher's mitt or a bat. */
  holds: "glove" | "mitt" | "bat";
  /** The throwing arm, or the side they bat from. */
  side: "L" | "R";
}

/** Stand in while a team has no players of its own. */
export const SAMPLE_PLAYERS: readonly UniformPlayer[] = [
  { id: "uniform-2", lastName: "Blipit", number: "24", holds: "glove", side: "R" },
  { id: "uniform-6", lastName: "Blipit", number: "24", holds: "bat", side: "R" },
];

/** Metres to the side, and which way someone faces in radians. */
const PLACES = {
  alone: [{ x: 0, yaw: 0.2 }],
  pair: [
    { x: -0.62, yaw: 0.25 },
    { x: 0.62, yaw: -0.25 },
  ],
} as const;
/** What one player's picture is about, like their face while a face is picked. */
export type UniformShot = "whole" | "waist" | "face" | "legs" | "hands";

/** How high to look and how much height to show, in metres, for somebody of average height. */
const SHOTS: Record<UniformShot, { at: number; tall: number; wide: number }> = {
  whole: { at: 0.98, tall: 2.2, wide: 0.9 },
  waist: { at: 1.42, tall: 1.15, wide: 0.9 },
  face: { at: 1.695, tall: 0.44, wide: 0.34 },
  legs: { at: 0.42, tall: 1.05, wide: 0.7 },
  hands: { at: 1.05, tall: 1.25, wide: 0.9 },
};
const FIELD_OF_VIEW = 20;
/** Metres of height in the picture for every metre of distance. */
const VIEW = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
const SKY = "#a9c3d6";
const GRASS = "#5d8344";

const facesOf = (players: readonly UniformPlayer[]): string[] => {
  const casting = new Casting();
  for (const { id, look } of players) if (look) casting.remember(id, look);
  return players.map(({ id }) => casting.lookOf({ id, kind: "player" }).face);
};

/** One player at home, or two in a team's home and road uniforms. Draws only when something changed, to spare the battery. */
export class UniformScene {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 100);
  private readonly stands = [new Group(), new Group()] as const;
  private cast: Character[] = [];
  private places: readonly { x: number; yaw: number }[] = PLACES.pair;
  /** Counts what was asked for, so that a face that arrives late can't bring back somebody else. */
  private asked = 0;
  private turned = 0;
  private shot: UniformShot | undefined;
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
    this.scene.add(new HemisphereLight("#dfeaff", "#6a6048", 1.6), sun, grass, ...this.stands);
  }

  static async create(
    canvas: HTMLCanvasElement,
    baseUrl: string,
    signal: AbortSignal,
    drawLogos: DrawLogos,
    players: readonly UniformPlayer[] = SAMPLE_PLAYERS,
  ): Promise<UniformScene> {
    let scene: UniformScene | null = null;
    const library = await loadCharacterLibrary({
      quality: "medium",
      baseUrl,
      signal,
      drawLogos,
      onLogo: () => scene?.draw(),
      faces: facesOf(players),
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

  /** Resolves once they are in the picture. Until then, whoever was there stays. */
  async dress(
    { colors, abbreviation, logo }: UniformTeam,
    players: readonly UniformPlayer[] = SAMPLE_PLAYERS,
  ): Promise<void> {
    const asked = ++this.asked;
    await this.library.welcome(players);
    if (asked !== this.asked) return;
    this.cast.forEach((character) => character.dispose());
    this.places = players.length === 1 ? PLACES.alone : PLACES.pair;
    this.cast = players.map(({ id, lastName, number, look, holds, side }, i) => {
      const bats = holds === "bat";
      const character = this.library.create({
        id,
        kind: "player",
        ...(look && { physique: shapeOf(look) }),
        look: { ...colors, home: i === 0, abbreviation, logo },
        jerseyName: lastName,
        jerseyNumber: number,
        head: bats ? "helmet" : "cap",
        earFlap: side === "L" ? "r" : "l",
        glove: bats ? "none" : holds === "mitt" ? "mitt" : "field",
        throws: side,
        catcherGear: holds === "mitt",
      });
      const pose = sampleMotion(bats ? "bat_rest" : "stand", 0, { side, style: 0.5 });
      character.setDistance(4);
      character.applyPose(solvePose(pose, REST_SKELETON));
      character.setBat(pose.batDir);
      this.stands[i].position.x = this.places[i].x;
      this.stands[i].add(character.object);
      return character;
    });
    this.aim();
    this.draw();
  }

  /** Turns everybody on the spot, in radians. */
  turn(angle: number): void {
    this.turned = angle;
    this.draw();
  }

  /** Moves the camera to one part of a player who is alone. Without a shot, it fits the picture. */
  frameOn(shot: UniformShot | undefined): void {
    if (shot === this.shot) return;
    this.shot = shot;
    this.aim();
    this.draw();
  }

  resize(width: number, height: number): void {
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.aim();
    this.draw();
  }

  /** Far enough back for everybody to fit, whatever the shape of the picture. */
  private aim(): void {
    const { camera } = this;
    const { aspect } = camera;
    if (this.shot && this.places.length === 1) {
      const { at, tall, wide } = SHOTS[this.shot];
      // The whole body stays in one frame, so that somebody taller looks taller.
      const scale = this.shot === "whole" ? 1 : (this.cast[0]?.scale ?? 1);
      const height = at * scale;
      camera.position.set(0, height, (Math.max(tall, wide / aspect) * scale) / VIEW);
      camera.lookAt(0, height, 0);
    } else if (this.places.length > 1) {
      camera.position.set(0, 1.35, Math.max(5.9, 6.6 / aspect));
      camera.lookAt(0, 0.98, 0);
    } else if (aspect < 0.95) {
      camera.position.set(0, 1.3, Math.max(2.25, 1.3 / aspect) / VIEW);
      camera.lookAt(0, 1, 0);
    } else {
      // Wide pictures have room for a face, or for the shoes, but not for both.
      camera.position.set(0, 1.5, 1.4 / VIEW);
      camera.lookAt(0, 1.38, 0);
    }
    camera.updateProjectionMatrix();
  }

  private draw(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.places.forEach(({ yaw }, i) => (this.stands[i].rotation.y = yaw + this.turned));
      this.renderer.render(this.scene, this.camera);
    });
  }

  dispose(): void {
    this.asked++;
    cancelAnimationFrame(this.frame);
    this.library.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
