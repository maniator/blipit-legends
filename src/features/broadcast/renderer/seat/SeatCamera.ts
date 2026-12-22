import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { PerspectiveCamera } from "three";

import type { Seat } from "../ballpark/stands";
import type { Attention, Gaze } from "./gaze";
import {
  aboveCover,
  awaitPitch,
  catchUp,
  drift,
  ease,
  followBall,
  gazeAt,
  lensFor,
  lensForScreen,
  zoomed,
} from "./gaze";
import { LookControls } from "./LookControls";
import { eyeAt, SCREEN } from "./seats";

const MAX_ZOOM = 7;
/** How far a head can tip. */
const PITCH = { down: -1.1, up: 0.9 };
/** On stages up to this wide, a panel lies over the lower half (`cq.narrow`). */
const NARROW = 640;
const KEYS_HELP =
  "Your view of the ballpark. Arrow keys look around, plus and minus zoom, Home goes back to the play.";

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

/** The eyes of somebody in a seat: they stay put, look round, and can raise binoculars. */
export class SeatCamera {
  private eye: Vec3 = [0, 0, 0];
  private gaze: Gaze = { yaw: 0, pitch: 0 };
  private zoom = 1;
  /** Vertical lens angle before the viewer's own zoom. Glides like the head does. */
  private lens = 0;
  /** Turn at once instead of gliding: a new seat, or motion that would bother the viewer. */
  private jump = true;
  private readonly controls: LookControls;
  /** A panel is open, which on a narrow stage covers the lower half of the picture. */
  covered = false;
  attention: Attention = "play";

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly onAttention: (attention: Attention) => void,
    public still: boolean,
  ) {
    this.controls = new LookControls(canvas, KEYS_HELP, {
      onTurn: (yaw, pitch) => this.turn(yaw, pitch),
      onZoom: (factor) => (this.zoom = clamp(this.zoom * factor, 1, MAX_ZOOM)),
      onHome: () => this.look("play"),
      lens: () => ({ fov: camera.fov, zoom: this.zoom }),
    });
  }

  sit(seat: Seat): void {
    this.eye = eyeAt(seat);
    this.zoom = 1;
    this.jump = true;
    this.look("play");
  }

  setActive(active: boolean): void {
    this.controls.setActive(active);
  }

  look(attention: Attention): void {
    if (attention === this.attention) return;
    this.attention = attention;
    this.onAttention(attention);
  }

  /**
   * `ball` is where a batted ball is, or null while there is none to follow. `running` is somebody
   * stealing a base, which needs the whole infield.
   */
  update(ball: Vec3 | null, dt: number, running = false): void {
    const { aspect } = this.camera;
    const { zoom } = this;
    const usual = lensFor(this.eye, aspect, 1);
    let wanted = { gaze: this.gaze, fov: usual };
    if (this.attention === "screen") {
      wanted = {
        gaze: gazeAt(this.eye, SCREEN.centre),
        fov: lensForScreen(this.eye, SCREEN, aspect),
      };
    } else if (this.attention === "play")
      wanted =
        ball && !this.still
          ? followBall(this.eye, ball, { fov: usual, aspect, zoom })
          : awaitPitch(this.eye, { aspect, zoom });
    // With motion turned off the view holds still, so it has to suit the pitch and the play.
    if (this.attention === "play" && (this.still || running)) wanted.fov = usual;
    if (this.covered && this.canvas.clientWidth <= NARROW)
      wanted.gaze = aboveCover(wanted.gaze, { fov: wanted.fov, aspect, zoom });
    const atOnce = this.jump || this.still;
    if (this.attention !== "own")
      this.gaze = atOnce ? wanted.gaze : drift(this.gaze, wanted.gaze, dt);
    this.lens = atOnce ? wanted.fov : ease(this.lens, wanted.fov, dt);
    if (ball && !atOnce && this.attention === "play")
      this.gaze = catchUp(this.eye, this.gaze, ball, { fov: this.lens, aspect, zoom, dt });
    this.jump = false;
    const { yaw, pitch } = this.gaze;
    const [x, y, z] = this.eye;
    const flat = Math.cos(pitch);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(x + Math.sin(yaw) * flat, y + Math.sin(pitch), z + Math.cos(yaw) * flat);
    const fov = zoomed(this.lens, this.zoom);
    if (this.camera.fov === fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  private turn(yaw: number, pitch: number): void {
    this.look("own");
    this.gaze = {
      yaw: this.gaze.yaw + yaw,
      pitch: clamp(this.gaze.pitch + pitch, PITCH.down, PITCH.up),
    };
  }

  dispose(): void {
    this.controls.dispose();
  }
}
