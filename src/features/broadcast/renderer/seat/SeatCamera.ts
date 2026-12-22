import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { PerspectiveCamera } from "three";

import type { Seat } from "../ballpark/stands";
import { ask, type CloseUp, magnified, sway, usesGlasses } from "./closeUp";
import type { Attention, Gaze } from "./gaze";
import {
  aboveCover,
  aboveCoverInGlasses,
  awaitPitch,
  BATTER,
  catchUp,
  drift,
  ease,
  followBall,
  gazeAt,
  lensFor,
  lensForScreen,
  LOOKING_ROUND,
  zoomed,
} from "./gaze";
import { LookControls } from "./LookControls";
import { eyeAt, SCREEN } from "./seats";

/** How far a head can tip. */
const PITCH = { down: -1.1, up: 0.9 };
const ROUND = 0.9;
/** On stages up to this wide, a panel lies over the lower half (`cq.narrow`). */
const NARROW = 640;
const KEYS_HELP =
  "Your view of the ballpark. Arrow keys look around. Plus leans in, then raises binoculars, and minus puts them down. Home goes back to the play.";

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

/** The eyes of somebody in a seat: they stay put, look round, and can raise binoculars. */
export class SeatCamera {
  private eye: Vec3 = [0, 0, 0];
  private gaze: Gaze = { yaw: 0, pitch: 0 };
  private closeUp: CloseUp = { asked: 1 };
  /** Seconds of holding binoculars, for the sway of the hands. */
  private held = 0;
  /** Vertical lens angle before the viewer's own zoom. Glides like the head does. */
  private lens = 0;
  /** Turn at once instead of gliding: a new seat, or motion that would bother the viewer. */
  private jump = true;
  private readonly controls: LookControls;
  /** False while the television cameras have the picture, as in a replay. */
  private active = true;
  /** A panel is open, which on a narrow stage covers the lower half of the picture. */
  covered = false;
  attention: Attention = "play";

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    /** They look at something else, or raised or lowered their binoculars. */
    private readonly onChange: () => void,
    public still: boolean,
  ) {
    this.controls = new LookControls(canvas, KEYS_HELP, {
      onTurn: (yaw, pitch) => this.turn(yaw, pitch),
      onZoom: (factor) => this.zoomBy(factor),
      onHome: () => this.look("play"),
      lens: () => ({ fov: camera.fov, zoom: this.zoom }),
    });
  }

  sit(seat: Seat): void {
    this.eye = eyeAt(seat);
    this.closeUp = { asked: 1 };
    this.jump = true;
    this.look("play");
  }

  get glasses(): boolean {
    return this.active && usesGlasses(this.closeUp);
  }

  private get zoom(): number {
    return magnified(this.closeUp);
  }

  setActive(active: boolean): void {
    const had = this.glasses;
    this.controls.setActive(active);
    this.active = active;
    if (had !== this.glasses) this.onChange();
  }

  look(attention: Attention): void {
    if (attention === this.attention) return;
    this.attention = attention;
    this.onChange();
  }

  /**
   * `ball` is where a batted ball or a new pitcher is, or null while there is none to follow. `running` is somebody
   * stealing a base, which needs the whole infield.
   */
  update(ball: Vec3 | null, dt: number, running = false): void {
    const { aspect } = this.camera;
    const { zoom, glasses } = this;
    /** Binoculars show a circle, however wide the picture is. */
    const seen = glasses ? Math.min(aspect, ROUND) : aspect;
    const usual = lensFor(this.eye, aspect, 1);
    let wanted = { gaze: this.gaze, fov: glasses ? this.lens : Math.max(usual, LOOKING_ROUND) };
    if (this.attention === "screen") {
      wanted = {
        gaze: gazeAt(this.eye, SCREEN.centre),
        fov: lensForScreen(this.eye, SCREEN, aspect),
      };
    } else if (this.attention === "play")
      wanted =
        ball && !this.still
          ? followBall(this.eye, ball, { fov: usual, aspect: seen, zoom })
          : awaitPitch(this.eye, { aspect, zoom });
    // They are raised to see the batter up close, and hold little else.
    if (glasses && this.attention === "play" && (!ball || this.still))
      wanted.gaze = gazeAt(this.eye, BATTER);
    // With motion turned off the view holds still, so it has to suit the pitch and the play.
    if (this.attention === "play" && (this.still || running)) wanted.fov = usual;
    if (this.covered && this.canvas.clientWidth <= NARROW)
      wanted.gaze = (glasses ? aboveCoverInGlasses : aboveCover)(wanted.gaze, {
        fov: wanted.fov,
        aspect,
        zoom,
      });
    const atOnce = this.jump || this.still;
    if (this.attention !== "own")
      this.gaze = atOnce ? wanted.gaze : drift(this.gaze, wanted.gaze, dt);
    this.lens = atOnce ? wanted.fov : ease(this.lens, wanted.fov, dt);
    if (ball && !atOnce && this.attention === "play")
      this.gaze = catchUp(this.eye, this.gaze, ball, { fov: this.lens, aspect: seen, zoom, dt });
    this.jump = false;
    this.held = this.glasses && !this.still ? this.held + dt : 0;
    const hands = this.held ? sway(this.held) : { yaw: 0, pitch: 0 };
    const yaw = this.gaze.yaw + hands.yaw;
    const pitch = this.gaze.pitch + hands.pitch;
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

  private zoomBy(factor: number): void {
    const had = this.glasses;
    this.closeUp = ask(this.closeUp, factor);
    if (had !== this.glasses) this.onChange();
  }

  dispose(): void {
    this.controls.dispose();
  }
}
