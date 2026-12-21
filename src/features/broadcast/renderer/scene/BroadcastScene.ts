import type {
  Ballpark,
  CharacterLibrary,
  CreateBallpark,
  LoadCharacterLibrary,
  QualityLevel,
  ScoreboardFeed,
  TeamLook,
  TimeOfDay,
} from "@feat/broadcast/renderer/types";
import { sampleBall } from "@feat/broadcast/timeline/sampling";
import type { CrowdReaction, PlayScript } from "@feat/broadcast/timeline/types";
import { PCFSoftShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import type { CameraMode } from "../cameras/CameraRig";
import { CameraRig } from "../cameras/CameraRig";
import { ActorPool } from "./ActorPool";
import { BallView } from "./BallView";
import { FrameGovernor } from "./FrameGovernor";
import { createSketchLibrary } from "./sketchCharacters";

export interface SceneParts {
  loadCharacterLibrary: LoadCharacterLibrary | null;
  createBallpark: CreateBallpark;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  quality: QualityLevel;
  timeOfDay: TimeOfDay;
  looks: readonly [TeamLook, TeamLook];
  identity: string;
  baseUrl: string;
  reducedMotion: boolean;
  signal: AbortSignal;
  onProgress?: (fraction: number) => void;
  onContextLost: () => void;
}

export interface SceneFrame {
  script: PlayScript;
  time: number;
  replaying: boolean;
}

const PIXEL_RATIO: Record<QualityLevel, number> = { low: 1, medium: 1.35, high: 1.75, ultra: 2 };

/** Owns the WebGL context and everything in it. React never touches three.js objects. */
export class BroadcastScene {
  readonly camera = new PerspectiveCamera(30, 16 / 9, 0.3, 900);
  private readonly scene = new Scene();
  private readonly rig = new CameraRig(this.camera);
  private readonly ball: BallView;
  private readonly actors: ActorPool;
  private readonly governor: FrameGovernor;
  private orbit: OrbitControls | null = null;
  private clock = 0;

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly park: Ballpark,
    private readonly library: CharacterLibrary,
    private readonly options: SceneOptions,
    scene: Scene,
  ) {
    this.scene = scene;
    this.ball = new BallView(scene);
    this.actors = new ActorPool(scene, library, options.looks);
    this.governor = new FrameGovernor(this.maxPixelRatio, (ratio) => this.applyPixelRatio(ratio));
    options.canvas.addEventListener("webglcontextlost", this.handleLost);
    // Something worth looking at until the first play is ready.
    this.camera.position.set(0, 36, 34);
    this.camera.lookAt(0, 0, -42);
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    park.setReducedMotion(options.reducedMotion);
  }

  static async create(options: SceneOptions, parts: SceneParts): Promise<BroadcastScene> {
    const { canvas, quality, onProgress, signal } = options;
    const renderer = new WebGLRenderer({
      canvas,
      antialias: quality !== "low",
      powerPreference: "high-performance",
    });
    renderer.shadowMap.enabled = quality !== "low";
    renderer.shadowMap.type = PCFSoftShadowMap;
    const scene = new Scene();
    let park: Ballpark | null = null;
    let library: CharacterLibrary | null = null;
    try {
      const { looks: teams, timeOfDay, identity, baseUrl } = options;
      const people = parts.loadCharacterLibrary
        ? parts
            .loadCharacterLibrary({
              quality,
              baseUrl,
              signal,
              onProgress: (f) => onProgress?.(f * 0.6),
            })
            // Missing character data should not cost the viewer the game.
            .catch(() => createSketchLibrary())
        : createSketchLibrary();
      [park, library] = await Promise.all([
        parts.createBallpark({ scene, renderer, quality, timeOfDay, teams, identity, baseUrl }),
        people,
      ]);
      signal.throwIfAborted();
      onProgress?.(1);
      return new BroadcastScene(renderer, park, library, options, scene);
    } catch (error) {
      park?.dispose();
      library?.dispose();
      renderer.dispose();
      throw error;
    }
  }

  private handleLost = (event: Event): void => {
    event.preventDefault();
    this.options.onContextLost();
  };

  private get maxPixelRatio(): number {
    return Math.min(PIXEL_RATIO[this.options.quality], window.devicePixelRatio || 1);
  }

  private applyPixelRatio(ratio: number): void {
    this.renderer.setPixelRatio(ratio);
  }

  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    this.renderer.setPixelRatio(this.governor.ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  react(reaction: CrowdReaction, intensity: number, favors: 0 | 1 | null): void {
    this.park.react(reaction, intensity, favors);
  }

  setScoreboard(feed: ScoreboardFeed): void {
    this.park.setScoreboard(feed);
  }

  setReducedMotion(reduced: boolean): void {
    this.park.setReducedMotion(reduced);
  }

  /** Gets a script's cast ready a little at a time. Returns true while there is more to do. */
  prepare(script: PlayScript): boolean {
    return this.actors.prepare(script);
  }

  private setFree(free: boolean): void {
    if (free === (this.orbit !== null)) return;
    if (!free) {
      this.orbit?.dispose();
      this.orbit = null;
      return;
    }
    this.orbit = new OrbitControls(this.camera, this.options.canvas);
    this.orbit.target.set(0, 1, -12);
    this.camera.position.set(-12, 9, 14);
    this.camera.fov = 45;
    this.camera.updateProjectionMatrix();
    this.orbit.maxPolarAngle = Math.PI / 2 - 0.03;
    this.orbit.minDistance = 3;
    this.orbit.maxDistance = 110;
    this.orbit.update();
  }

  /** Draws one frame. `dt` is presentation time, so a paused broadcast holds still. */
  render(frame: SceneFrame | null, mode: CameraMode, dt: number): void {
    this.clock += dt;
    this.setFree(mode === "free");
    if (frame) {
      this.rig.update(frame, mode, Math.max(dt, 1 / 120));
      this.orbit?.update();
      this.camera.updateMatrixWorld();
      this.actors.update(frame.script, frame.time, this.camera);
      const held = frame.script.ball.some(
        (s) => s.kind === "held" && s.t0 <= frame.time && frame.time < s.t1,
      );
      this.ball.update(sampleBall(frame.script, frame.time), held, this.camera);
    }
    this.park.update(this.clock, dt, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  /** Real frame durations in, resolution changes out. */
  measure(seconds: number): void {
    this.governor.sample(seconds);
  }

  stats(): { calls: number; triangles: number; ratio: number } {
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles, ratio: this.governor.ratio };
  }

  dispose(): void {
    this.options.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.orbit?.dispose();
    this.actors.dispose();
    this.ball.dispose();
    this.library.dispose();
    this.park.dispose();
    this.renderer.dispose();
  }
}
