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
import { sampleBall, sampleRoot } from "@feat/broadcast/timeline/sampling";
import type { CrowdReaction, PlayScript } from "@feat/broadcast/timeline/types";
import {
  ACESFilmicToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";

import type { CameraMode } from "../cameras/CameraRig";
import { CameraRig } from "../cameras/CameraRig";
import type { CameraPose } from "../cameras/FreeCamera";
import { FreeCamera, poseOf } from "../cameras/FreeCamera";
import { focusFor, PictureFinish } from "../finish/PictureFinish";
import { ActorPool } from "./ActorPool";
import { BallView } from "./BallView";
import { FrameGovernor } from "./FrameGovernor";
import { LooseBat } from "./LooseBat";
import { createSketchLibrary } from "./sketchCharacters";
import { warmUp } from "./warmUp";

export interface SceneParts {
  loadCharacterLibrary: LoadCharacterLibrary | null;
  createBallpark: CreateBallpark;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  quality: QualityLevel;
  /** Give up some sharpness when the device falls behind. Off when the viewer chose a level. */
  adaptive: boolean;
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

/** Sharpest and softest picture per level, in device pixels per CSS pixel. */
const PIXEL_RATIO: Record<QualityLevel, { min: number; max: number }> = {
  low: { min: 1.2, max: 1.5 },
  medium: { min: 1.5, max: 2.25 },
  high: { min: 1.5, max: 2.5 },
  ultra: { min: 1.5, max: 3 },
};
/** Ultra draws finer than an ordinary monitor shows, which steadies thin lines and faces. */
const ULTRA_FINER_THAN_SCREEN = 1.5;

/** Longest side of a saved photo in pixels. Bigger ones could exhaust the graphics memory. */
const PHOTO_SIDE: Record<QualityLevel, number> = {
  low: 1920,
  medium: 2400,
  high: 2880,
  ultra: 3840,
};

/** Owns the WebGL context and everything in it. React never touches three.js objects. */
export class BroadcastScene {
  readonly camera = new PerspectiveCamera(30, 16 / 9, 0.3, 900);
  private readonly scene = new Scene();
  private readonly rig = new CameraRig(this.camera);
  private readonly ball: BallView;
  private readonly bat: LooseBat;
  private readonly actors: ActorPool;
  private readonly governor: FrameGovernor;
  private readonly finish: PictureFinish | null;
  private free: FreeCamera | null = null;
  /** Set while a photo is being framed; `before` is where the free view was, if it was on. */
  private photo: { before: CameraPose | null } | null = null;
  private clock = 0;
  private size: readonly [number, number] | null = null;
  private resized = false;

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly park: Ballpark,
    private readonly library: CharacterLibrary,
    private readonly options: SceneOptions,
    scene: Scene,
  ) {
    this.scene = scene;
    this.finish = PictureFinish.create(renderer, options.quality);
    // One picture takes several passes; count them together.
    renderer.info.autoReset = false;
    this.ball = new BallView(scene);
    this.bat = new LooseBat(scene);
    this.actors = new ActorPool(scene, library, options.looks);
    this.governor = new FrameGovernor(this.pixelRatios, () => (this.resized = true));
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
      // Finished pictures arrive with smooth edges already; only the plain path needs its own.
      antialias: quality === "low",
      powerPreference: "high-performance",
    });
    // Compresses bright sun the way film does; without it whites clip and shadows turn grey.
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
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
      onProgress?.(0.9);
      const created = new BroadcastScene(renderer, park, library, options, scene);
      await created.actors.rehearse(() =>
        warmUp(renderer, { scene, camera: created.camera, signal }),
      );
      signal.throwIfAborted();
      onProgress?.(1);
      return created;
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

  private get pixelRatios(): { min: number; max: number } {
    const { quality } = this.options;
    const { min, max } = PIXEL_RATIO[quality];
    const own = window.devicePixelRatio || 1;
    const screen = quality === "ultra" ? Math.max(own, ULTRA_FINER_THAN_SCREEN) : own;
    return { min: Math.min(min, screen), max: Math.min(max, screen) };
  }

  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    this.size = [width, height];
    this.resized = true;
  }

  /** Resizing wipes the canvas, so it only ever happens right before a new picture is drawn. */
  private applySize(): void {
    if (!this.resized || !this.size) return;
    this.resized = false;
    const [width, height] = this.size;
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

  private setFree(on: boolean): void {
    if (on === (this.free !== null)) return;
    this.free?.dispose();
    this.free = on ? new FreeCamera(this.camera, this.options.canvas) : null;
  }

  /** Free view back to where it starts, behind home plate. Does nothing in other views. */
  resetFreeView(): void {
    this.free?.reset();
  }

  /** Hands the camera on screen to the viewer, exactly as it stands. */
  startPhoto(): void {
    if (this.photo) return;
    this.photo = { before: this.free?.pose() ?? null };
    const start = this.free?.pose() ?? poseOf(this.camera, this.rig.metres);
    this.free?.dispose();
    this.free = new FreeCamera(this.camera, this.options.canvas, start);
  }

  /** Gives the camera back: to the broadcast, or to the free view where the viewer left it. */
  endPhoto(): void {
    if (!this.photo) return;
    const { before } = this.photo;
    this.photo = null;
    this.setFree(false);
    if (!before) return;
    this.setFree(true);
    this.free?.place(before);
  }

  /** Vertical angle of the lens in degrees. */
  get lens(): number {
    return this.camera.fov;
  }

  /** Only a camera the viewer holds has a lens to turn. */
  setLens(fov: number): void {
    this.free?.setLens(fov);
  }

  /** The picture on screen, drawn once more with finer detail, as a copy to keep. */
  photograph(): HTMLCanvasElement {
    const { canvas, quality } = this.options;
    this.applySize();
    const [width, height] = this.size ?? [canvas.width, canvas.height];
    const longest = Math.min(PHOTO_SIDE[quality], this.renderer.capabilities.maxTextureSize);
    const ratio = Math.max(this.renderer.getPixelRatio(), longest / Math.max(width, height));
    const copy = document.createElement("canvas");
    try {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
      this.camera.updateMatrixWorld();
      this.draw();
      copy.width = canvas.width;
      copy.height = canvas.height;
      const context = copy.getContext("2d", { alpha: false });
      if (!context) throw new Error("no 2D canvas");
      context.drawImage(canvas, 0, 0);
    } finally {
      this.resized = true;
      this.applySize();
      this.draw();
    }
    return copy;
  }

  /** Draws one frame. `dt` is presentation time, so a paused broadcast holds still. */
  render(frame: SceneFrame | null, mode: CameraMode, dt: number): void {
    this.applySize();
    this.clock += dt;
    if (!this.photo) this.setFree(mode === "free");
    if (frame) {
      this.rig.update(frame, this.photo ? "free" : mode, Math.max(dt, 1 / 120));
      this.free?.update(
        frame.script.actors
          .filter(({ visible }) => frame.time >= visible[0] && frame.time <= visible[1])
          .map((track) => sampleRoot(track, frame.time).at),
      );
      this.camera.updateMatrixWorld();
      this.actors.update(frame.script, frame.time, this.camera);
      this.bat.update(frame.script, frame.time);
      const held = frame.script.ball.some(
        (s) => s.kind === "held" && s.t0 <= frame.time && frame.time < s.t1,
      );
      this.ball.update(sampleBall(frame.script, frame.time), held, this.camera);
    }
    this.park.update(this.clock, dt, this.camera);
    this.draw();
  }

  private draw(): void {
    this.renderer.info.reset();
    if (!this.finish) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const focus = focusFor(this.rig.metres, this.camera.fov);
    // Whoever flies the camera decides what to look at, so nothing is left soft.
    this.finish.render(this.scene, this.camera, this.free ? { ...focus, strength: 0 } : focus);
  }

  /** Real frame durations in, resolution changes out. */
  measure(seconds: number): void {
    if (this.options.adaptive) this.governor.sample(seconds);
  }

  stats(): { quality: QualityLevel; calls: number; triangles: number; ratio: number } {
    const { calls, triangles } = this.renderer.info.render;
    return { quality: this.options.quality, calls, triangles, ratio: this.governor.ratio };
  }

  dispose(): void {
    this.photo = null;
    this.options.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.free?.dispose();
    this.actors.dispose();
    this.ball.dispose();
    this.bat.dispose();
    this.finish?.dispose();
    this.library.dispose();
    this.park.dispose();
    this.renderer.dispose();
  }
}
