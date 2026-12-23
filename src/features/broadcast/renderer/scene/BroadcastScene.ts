import type { Vec3 } from "@blipit/scene3d/field/geometry";
import type { Seat } from "@blipit/scene3d/renderer/ballpark/stands";
import type { CameraMode } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { FreeCamera } from "@blipit/scene3d/renderer/cameras/FreeCamera";
import { EyesView } from "@blipit/scene3d/renderer/eyes/EyesView";
import { loadFilm } from "@blipit/scene3d/renderer/finish/filmCurve";
import { type Focus, focusFor } from "@blipit/scene3d/renderer/finish/focus";
import { PictureFinish } from "@blipit/scene3d/renderer/finish/PictureFinish";
import { BallView } from "@blipit/scene3d/renderer/scene/BallView";
import { comingDown, outOfSight } from "@blipit/scene3d/renderer/scene/comingDown";
import { FrameGovernor } from "@blipit/scene3d/renderer/scene/FrameGovernor";
import { NEAR, nearPlaneOf } from "@blipit/scene3d/renderer/scene/nearPlane";
import { PortraitCamera } from "@blipit/scene3d/renderer/scene/PortraitCamera";
import { createSketchLibrary } from "@blipit/scene3d/renderer/scene/sketchCharacters";
import { warmUp } from "@blipit/scene3d/renderer/scene/warmUp";
import { Blink } from "@blipit/scene3d/renderer/seat/blink";
import { LiveFeed } from "@blipit/scene3d/renderer/seat/LiveFeed";
import { SeatView } from "@blipit/scene3d/renderer/seat/SeatView";
import type {
  Ballpark,
  CharacterLibrary,
  CreateBallpark,
  LoadCharacterLibrary,
  QualityLevel,
  ScoreboardFeed,
  TeamLook,
  TeamRoster,
  TimeOfDay,
} from "@blipit/scene3d/renderer/types";
import { zoneShow } from "@blipit/scene3d/renderer/zone/zoneShow";
import { ZoneView } from "@blipit/scene3d/renderer/zone/ZoneView";
import { sampleBallTurn } from "@blipit/scene3d/timeline/ballTurn";
import {
  gameBallShows,
  sampleBall,
  sampleRoot,
  sampleSpareBall,
} from "@blipit/scene3d/timeline/sampling";
import type { BallSegment, CrowdReaction, Shot } from "@blipit/scene3d/timeline/types";
import type { CrowdMusic } from "@feat/broadcast/audio/types";
import { closeLookOf } from "@feat/broadcast/closePitch/closeLook";
import { GraphicsLost } from "@feat/broadcast/downloadProblem";
import { gateOpen } from "@feat/broadcast/timeline/bullpen";
import type { SavedPlayerLooks } from "@feat/broadcast/timeline/physique";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { drawUniformLogos } from "@feat/teamLogos/drawUniformLogos";
import { theme } from "@shared/theme";
import { PCFSoftShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from "three";

import { ActorPool, SETTING_UP } from "./ActorPool";
import type { Laundry } from "./dirt";
import { LooseBat } from "./LooseBat";
import { type SavedNumbers, Shirts } from "./shirts";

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
  /** Who may appear for each side. */
  rosters?: readonly TeamRoster[];
  baseUrl: string;
  reducedMotion: boolean;
  /** How dirty everyone is, which outlives a change of quality. */
  laundry?: Laundry;
  /** Numbers saved with the players. */
  shirtNumbers: SavedNumbers;
  /** How the players look, where that is saved. */
  playerLooks?: SavedPlayerLooks;
  signal: AbortSignal;
  onProgress?: (fraction: number) => void;
  onContextLost: () => void;
}

export interface SceneFrame {
  script: PlayScript;
  time: number;
  replaying: boolean;
  /** Set for clips: how long this one has been on, its last moment, and its own camera if any. */
  elapsed?: number;
  until?: number;
  shot?: Omit<Shot, "t">;
  /** Set for clips that show the strike zone and the way of the pitch. */
  zone?: boolean;
  /** Set for live plays that are going to be cut away from, to be shown again. */
  shownAgain?: boolean;
  /** Seconds of play in each second of the viewer's: 1 unless told otherwise. */
  rate?: number;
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

/** The big screen's picture has about a quarter of the lines, so its players need less detail. */
const FEED_IS_SMALLER = 4;

/** As many as people ever warm up with at once: pitcher, infield, outfield and four in the bullpens. */
const SPARE_BALLS = 7;
/** Owns the WebGL context and everything in it. React never touches three.js objects. */
export class BroadcastScene {
  readonly camera = new PerspectiveCamera(30, 16 / 9, NEAR, 900);
  private readonly scene = new Scene();
  private readonly rig = new CameraRig(this.camera);
  private readonly ball: BallView;
  private readonly spares: readonly BallView[];
  private readonly bat: LooseBat;
  private readonly zone: ZoneView;
  private readonly actors: ActorPool;
  private readonly governor: FrameGovernor;
  private readonly finish: PictureFinish | null;
  private readonly portraits: PortraitCamera;
  private free: FreeCamera | null = null;
  /** Someone watching from the stands instead of through the television cameras. */
  readonly seat: SeatView;
  /** Someone watching through the eyes of a player or an umpire. */
  readonly eyes: EyesView;
  private feed: LiveFeed | null = null;
  private readonly blink = new Blink();
  /** Seconds at the start of a play during which nobody should be missing. */
  readonly settingUp = SETTING_UP;
  private calm: boolean;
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
    this.spares = Array.from({ length: SPARE_BALLS }, () => new BallView(scene));
    this.bat = new LooseBat(scene, options.playerLooks);
    this.zone = new ZoneView(scene, {
      strike: theme.colors.bsoStrike,
      ball: theme.colors.bsoBall,
    });
    this.actors = new ActorPool(
      scene,
      library,
      options.looks,
      options.laundry,
      new Shirts(options.shirtNumbers),
    );
    this.seat = new SeatView(this.camera, options.canvas, (seat) => this.takeSeat(seat));
    this.eyes = new EyesView(this.camera, options.canvas, () => this.takeEyes());
    this.portraits = new PortraitCamera(options.canvas, (id, picture) =>
      park.setPortrait(id, picture),
    );
    this.governor = new FrameGovernor(this.pixelRatios, () => (this.resized = true));
    options.canvas.addEventListener("webglcontextlost", this.handleLost);
    // Something worth looking at until the first play is ready.
    this.camera.position.set(0, 36, 34);
    this.camera.lookAt(0, 0, -42);
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    this.calm = options.reducedMotion;
    this.rig.steady = options.reducedMotion;
    park.setReducedMotion(options.reducedMotion);
    this.seat.setStill(options.reducedMotion);
    this.eyes.setStill(options.reducedMotion);
  }

  static async create(options: SceneOptions, parts: SceneParts): Promise<BroadcastScene> {
    const { canvas, quality, onProgress, signal } = options;
    const renderer = new WebGLRenderer({
      canvas,
      // Finished pictures arrive with smooth edges already; only the plain path needs its own.
      antialias: quality === "low",
      powerPreference: "high-performance",
    });
    loadFilm(renderer);
    renderer.shadowMap.enabled = quality !== "low";
    renderer.shadowMap.type = PCFSoftShadowMap;
    let lost = false;
    // Loading takes seconds, and a phone short of memory takes the graphics away just then.
    const noticeLoss = (event: Event) => {
      event.preventDefault();
      lost = true;
      options.onContextLost();
    };
    canvas.addEventListener("webglcontextlost", noticeLoss);
    const goOn = () => {
      signal.throwIfAborted();
      if (lost) throw new GraphicsLost("WebGL context lost");
    };
    const scene = new Scene();
    let park: Ballpark | null = null;
    let library: CharacterLibrary | null = null;
    let created: BroadcastScene | null = null;
    try {
      const { looks: teams, timeOfDay, identity, baseUrl, rosters } = options;
      const people = parts.loadCharacterLibrary
        ? parts
            .loadCharacterLibrary({
              quality,
              rosters,
              baseUrl,
              signal,
              drawLogos: drawUniformLogos,
              onProgress: (f) => onProgress?.(f * 0.6),
            })
            // Missing character data should not cost the viewer the game.
            .catch(() => createSketchLibrary())
        : createSketchLibrary();
      [park, library] = await Promise.all([
        parts.createBallpark({ scene, renderer, quality, timeOfDay, teams, identity, baseUrl }),
        people,
      ]);
      goOn();
      onProgress?.(0.9);
      const opened = new BroadcastScene(renderer, park, library, options, scene);
      created = opened;
      await opened.actors.rehearse(async () => {
        const into = opened.finish?.exposure ?? null;
        await warmUp(renderer, { scene, camera: opened.camera, into, signal });
        goOn();
        opened.rehearse();
      });
      goOn();
      onProgress?.(1);
      return opened;
    } catch (error) {
      if (created) created.dispose();
      else {
        park?.dispose();
        library?.dispose();
        renderer.dispose();
      }
      throw error;
    } finally {
      canvas.removeEventListener("webglcontextlost", noticeLoss);
    }
  }

  /**
   * Draws one picture behind the loading bar. Shadows, the finish and geometry only get ready by
   * being drawn, and doing it now keeps that work out of the first picture of the game.
   */
  private rehearse(): void {
    const { clientWidth, clientHeight } = this.options.canvas;
    this.resize(clientWidth, clientHeight);
    this.applySize();
    this.park.update(this.clock, 0, this.camera);
    // A soft background takes a pass of its own, so ask for one.
    this.draw({ metres: this.rig.metres, blur: 1 }, 0);
    // The stand-ins are not part of the show.
    this.renderer.setRenderTarget(null);
    this.renderer.clear();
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

  keepTime(music: CrowdMusic | null): void {
    this.park.keepTime(music);
  }

  /** Returns true when the big screen has just asked the home crowd for noise. */
  setScoreboard(feed: ScoreboardFeed): boolean {
    return this.park.setScoreboard(feed);
  }

  setReducedMotion(reduced: boolean): void {
    this.seat.setStill(reduced);
    this.eyes.setStill(reduced);
    this.calm = reduced;
    this.rig.steady = reduced;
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

  /** Only one way of watching has the canvas at a time, whichever order they are switched in. */
  private takeEyes(): void {
    this.setFree(false);
    this.seat.sit(null);
  }

  private takeSeat(seat: Seat | null): void {
    if (seat) {
      this.setFree(false);
      this.eyes.choose(null);
    }
    this.park.keepClear(seat && [seat.x, seat.y, seat.z]);
    const { renderer, scene, park } = this;
    if (seat) this.feed ??= new LiveFeed({ renderer, scene, park, quality: this.options.quality });
    else {
      this.feed?.dispose();
      this.feed = null;
    }
  }

  /** Free view back to where it starts, behind home plate. Does nothing in other views. */
  resetFreeView(): void {
    this.free?.reset();
  }

  /**
   * Draws one frame. `dt` is presentation time, so a paused broadcast holds still, and is kept
   * short for whatever moves by steps. `passed` is all of it, slow frames and hidden tabs
   * included: the crowd and the screen go by that, or they would fall behind the music.
   */
  render(frame: SceneFrame | null, mode: CameraMode, dt: number, passed = dt): void {
    this.applySize();
    this.clock += passed;
    // Whatever is shown again is for the television cameras, wherever the viewer is.
    const happening = !frame?.replaying && frame?.until === undefined;
    const seated = this.seat.taken && happening;
    const inside = this.eyes.taken && happening;
    const shot = (this.seat.taken || this.eyes.taken) && mode === "free" ? "auto" : mode;
    this.setFree(shot === "free");
    this.seat.setActive(seated);
    if (seated) this.seat.update(frame, dt);
    this.eyes.setActive(inside);
    if (inside && frame) this.eyes.update(frame, dt);
    let filmed = false;
    if (frame) {
      const { inning, atBat } = frame.script.event.before;
      this.park.turnSign((inning - 1) * 2 + atBat);
      if (!seated && !inside) this.rig.update(frame, shot, Math.max(dt, 1 / 120));
      this.free?.update(
        frame.script.actors
          .filter(({ visible }) => frame.time >= visible[0] && frame.time <= visible[1])
          .map((track) => sampleRoot(track, frame.time).at),
      );
      const free = this.free !== null;
      this.setNear(nearPlaneOf({ inside, seated, free, metres: this.rig.metres }));
      this.camera.updateMatrixWorld();
      if (seated && this.feed)
        filmed = this.feed.update({
          frame,
          viewer: this.camera,
          clock: this.clock,
          dt,
          pose: (camera) => this.pose(frame, camera, FEED_IS_SMALLER),
        });
      this.pose(frame, this.camera);
      const { script, time, rate = 1 } = frame;
      for (const team of [0, 1] as const) this.park.openGate(team, gateOpen(script, team, time));
      // The scoreboard follows the ball in play, never one that is only thrown to get loose.
      const soon = comingDown(script, time);
      this.park.watchBall(
        gameBallShows(script, time) ? sampleBall(script, time) : null,
        soon && { at: soon.at, seconds: soon.seconds / rate },
      );
    }
    this.park.update(this.clock, dt, this.camera);
    const focus = focusFor(this.rig.metres, this.camera.fov);
    // Whoever flies the camera decides what to look at, so nothing is left soft.
    // Nor does it streak, and neither for viewers who asked for less motion.
    const own = this.free !== null || seated || inside;
    // Shadows one frame late go unnoticed, and make room for the picture on the big screen.
    this.renderer.shadowMap.autoUpdate = !filmed;
    const awake =
      seated || inside ? this.blink.light(frame?.script ?? null, performance.now() / 1000) : 1;
    this.renderer.toneMappingExposure = awake;
    this.draw(own ? { ...focus, blur: 0 } : focus, own || this.calm ? 0 : dt);
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.autoUpdate = true;
    const watching = { mode: seated || inside ? null : shot, calm: this.calm };
    const show = frame && zoneShow({ ...frame, look: closeLookOf(frame.script.event) }, watching);
    if (show) this.zone.draw(this.renderer, this.camera, show);
    // A batter who is looked out of has no head to take a picture of.
    if (frame && this.eyes.own?.track.role !== "batter") this.portraits.watch(frame, this.camera);
  }

  private setNear(near: number): void {
    if (Math.abs(near / this.camera.near - 1) < 0.02) return;
    this.camera.near = near;
    this.camera.updateProjectionMatrix();
  }

  /** Puts the players and the ball where they belong. Only those `camera` can see are shown. */
  private pose({ script, time, rate }: SceneFrame, camera: PerspectiveCamera, smaller = 1): void {
    const own = camera === this.camera ? this.eyes.own : null;
    this.actors.update(script, time, camera, { own, smaller });
    this.bat.update(script, time);
    const shows = gameBallShows(script, time) && !outOfSight(script, time);
    const show = (view: BallView, at: Vec3 | null, ball: BallSegment[]): void => {
      const turned = () => sampleBallTurn(script, ball, time);
      view.update(at, { ball, time, turned, rate }, camera);
    };
    show(this.ball, shows ? sampleBall(script, time) : null, script.ball);
    this.spares.forEach((view, n) =>
      show(view, sampleSpareBall(script, n, time), script.spareBalls[n] ?? []),
    );
  }

  private draw(focus: Focus, dt: number): void {
    const { scene, camera } = this;
    this.renderer.info.reset();
    if (this.finish) this.finish.render({ scene, camera, focus, dt });
    else this.renderer.render(scene, camera);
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
    this.options.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.free?.dispose();
    this.seat.dispose();
    this.eyes.dispose();
    this.feed?.dispose();
    this.actors.dispose();
    this.ball.dispose();
    this.spares.forEach((view) => view.dispose());
    this.bat.dispose();
    this.zone.dispose();
    this.finish?.dispose();
    this.library.dispose();
    this.park.dispose();
    this.renderer.dispose();
  }
}
