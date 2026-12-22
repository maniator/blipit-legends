import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import { groundHeight } from "@feat/broadcast/field/ground";
import type { PlayScript } from "@feat/broadcast/timeline/types";
import type { PerspectiveCamera } from "three";

import type { OwnBody } from "../scene/ActorPool";
import { aboveCover, ease, type Gaze, gazeAt, type Lens, zoomed } from "../seat/gaze";
import { LookControls } from "../seat/LookControls";
import { liveFrom, lookOf } from "./attention";
import { glide, type Gliding } from "./glide";
import { headOf, type HeadPlace } from "./head";
import { personAt, railSpot } from "./person";
import type { EyesChoice } from "./roles";

/** Following the play, or looking wherever the viewer turned to. */
export type EyesAttention = "play" | "own";

/** Eyes above and in front of the joint that a head turns on, in metres. */
const EYES = { up: 0.09, ahead: 0.1 };
/** From here the picture starts: close enough for the viewer's own hands, bat and glove. */
export const EYES_NEAR = 0.12;
/**
 * How the view trails the real head as it moves about on its body: seconds behind, and metres at
 * most. Up and down is softest, or every stride and every crouch would shake the picture.
 */
const SWAY = { time: 0.14, leash: 0.12 };
const BOB = { time: 0.36, leash: 0.8 };
/** Further than this below the real head, the view is inside its own chest, which is left out. */
const IN_CHEST = 0.2;
/** Seconds a head takes to come round, and radians a second at most. */
const CALM = { time: 0.42, fastest: 2.2 };
/** The same once a ball is about to leave the picture. */
const HURRY = { time: 0.16, fastest: 3.6 };
/** Share of the half-picture from which that is so. */
const NEAR_EDGE = 0.45;
/** A person who gets this far in one picture did not walk there: the view cuts. */
const CUT = 1.5;
/** Metres a second nobody runs faster than, for devices that miss pictures. */
const SPRINT = 10;
/** Lens in degrees up and down: people far from the plate lean in a little while they wait. */
const LENS = { wide: 44, far: 24, live: 56, upright: 58, uprightFar: 34, uprightLive: 74 };
/** How far above the middle a ball in the air may be, as a share of the picture's height. */
const BALL_HIGH = 0.3;
const LEAN = { from: 22, to: 85 };
const UPRIGHT = 1.05;
const MAX_ZOOM = 7;
const TIPPED = { down: -1.2, up: 1.2 };
/** Stages up to this wide have a panel over the lower half (`cq.narrow`). */
const NARROW = 640;
/** Standing at the dugout rail. */
const RAIL_EYES = 1.62;
/** With motion turned off: slower than this for so long, somebody has arrived. */
const AT_REST = { speed: 0.15, seconds: 0.6 };
/** With motion turned off: how far somebody moves before it is worth another picture. */
const MOVED = 0.6;
/**
 * With motion turned off: until somebody who leaves is this far away, they are left out of the
 * picture. A shoulder brushing past a view that stands still would fill it.
 */
const CLEAR = 1.4;
const KEYS_HELP =
  "The game through somebody's eyes. Arrow keys look around, plus and minus zoom, Home goes back to the play.";

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
const apart = (a: Vec3, b: Vec3): number => Math.hypot(...a.map((v, i) => v - b[i]));

const railHead = (team: 0 | 1): HeadPlace => {
  const { at, yaw } = railSpot(team);
  const ground = groundHeight(...at);
  const still: GroundPoint = [0, 0];
  return {
    at: [at[0], ground + RAIL_EYES - EYES.up, at[1]],
    facing: yaw,
    feet: [at[0], ground, at[1]],
    moving: still,
  };
};

/** Lens for somebody standing `metres` from the plate. */
export const lensAt = (metres: number, aspect: number, live: boolean): number => {
  const [near, far, open] =
    aspect < UPRIGHT
      ? [LENS.upright, LENS.uprightFar, LENS.uprightLive]
      : [LENS.wide, LENS.far, LENS.live];
  if (live) return open;
  return near + (far - near) * clamp((metres - LEAN.from) / (LEAN.to - LEAN.from), 0, 1);
};

const shortest = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

const nearEdge = (eye: Vec3, gaze: Gaze, ball: Vec3, { fov, aspect, zoom }: Lens): boolean => {
  const at = gazeAt(eye, ball);
  const half = (zoomed(fov, zoom) * Math.PI) / 360;
  const across = Math.atan(Math.tan(half) * aspect);
  return (
    Math.abs(shortest(at.yaw - gaze.yaw)) > across * NEAR_EDGE ||
    Math.abs(at.pitch - gaze.pitch) > half * NEAR_EDGE
  );
};

/** A ball overhead stays high in the picture, so that something of the park shows below it. */
const keepGround = ({ yaw, pitch }: Gaze, seen: number): Gaze => ({
  yaw,
  pitch: pitch > 0 ? Math.max(0, pitch - ((seen * Math.PI) / 180) * BALL_HIGH) : pitch,
});

interface Moment {
  script: PlayScript;
  time: number;
}

/** The game through the eyes of a player or an umpire. Nothing exists until one is chosen. */
export class EyesView {
  private choice: EyesChoice | null = null;
  private controls: LookControls | null = null;
  private listeners = new Set<() => void>();
  private active = false;
  private disposed = false;
  private covered = false;
  private still = false;
  private last = 0;
  private readonly usualNear: number;

  /** The head as the viewer rides along with it: every step of the real one, but softer. */
  private joint: Vec3 | null = null;
  /** Where that head is on its body, from the feet. */
  private carried: Gliding[] = [];
  private gaze: Gaze = { yaw: 0, pitch: 0 };
  private turning: Gaze = { yaw: 0, pitch: 0 };
  private lens = 0;
  private zoom = 1;
  private jump = true;
  /** Seconds the person has been standing still. */
  private resting = 0;
  /** With motion turned off: the picture suits where the person is now. */
  private settled = false;
  /** With motion turned off: the viewer did something that needs another picture. */
  private refit = false;
  private who: string | null = null;
  private looking: EyesAttention = "play";
  /** Whose head the camera is in right now; it must not fill the picture. */
  own: OwnBody | null = null;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly onTake: () => void = () => {},
  ) {
    this.usualNear = camera.near;
  }

  get taken(): boolean {
    return this.choice !== null;
  }

  /** Null leaves. */
  choose(choice: EyesChoice | null): void {
    if (this.disposed) return;
    if (choice && !this.controls) {
      // First, so that whoever had the canvas gives it back.
      this.onTake();
      this.controls = new LookControls(this.canvas, KEYS_HELP, {
        onTurn: (yaw, pitch) => this.turn(yaw, pitch),
        onZoom: (factor) => (this.zoom = clamp(this.zoom * factor, 1, MAX_ZOOM)),
        onHome: () => this.look("play"),
        lens: () => ({ fov: this.camera.fov, zoom: this.zoom }),
      });
    }
    if (!choice && this.choice) {
      this.setActive(false);
      this.controls?.dispose();
      this.controls = null;
    }
    this.choice = choice;
    this.jump = true;
    this.zoom = 1;
    this.look("play");
  }

  /** Motion that would bother this viewer: the view waits for a person to arrive, then cuts. */
  setStill(still: boolean): void {
    this.still = still;
  }

  /** False while a replay has the picture. */
  setActive(active: boolean): void {
    this.controls?.setActive(active);
    if (active === this.active) return;
    this.active = active;
    this.camera.near = active ? EYES_NEAR : this.usualNear;
    this.camera.updateProjectionMatrix();
    this.own = null;
    if (active) this.jump = true;
  }

  setCovered(covered: boolean): void {
    this.refit ||= covered !== this.covered;
    this.covered = covered;
  }

  look(attention: EyesAttention): void {
    if (attention === "play") this.refit = true;
    if (attention === this.looking) return;
    this.looking = attention;
    this.listeners.forEach((listener) => listener());
  }

  attention = (): EyesAttention => this.looking;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private turn(yaw: number, pitch: number): void {
    this.look("own");
    this.turning = { yaw: 0, pitch: 0 };
    this.gaze = {
      yaw: this.gaze.yaw + yaw,
      pitch: clamp(this.gaze.pitch + pitch, TIPPED.down, TIPPED.up),
    };
  }

  /** `dt` is zero while the broadcast is paused, but a head can still turn then. */
  update({ script, time }: Moment, dt: number): void {
    if (!this.choice) return;
    const now = performance.now();
    const seconds = dt || Math.min(0.1, (now - this.last) / 1000);
    this.last = now;

    const track = personAt(script, time, this.choice);
    if (!track && this.choice.kind === "role" && this.joint && !this.jump) {
      // Between two people with this job, the view stays where the last one left it.
      this.own = null;
      this.aim(this.eyeAt(this.joint, this.gaze.yaw));
      return;
    }
    const head = track ? headOf(track, time) : railHead(this.teamOf(script));
    const who = track ? (track.playerId ?? track.role) : "rail";
    const someoneElse = who !== this.who;
    this.who = who;
    // With motion turned off a person may run off, and the view stays where it is.
    const far = CUT + SPRINT * seconds;
    const moved = !this.still && this.joint !== null && apart(this.joint, head.at) > far;
    const cut = this.jump || !this.joint || someoneElse || moved;
    this.jump = false;

    const live = time >= liveFrom(script);
    // Whoever looked away from the last person starts out with the play again.
    if (cut) this.look("play");
    // With motion turned off: one steady picture until the person stands still somewhere else.
    this.resting = Math.hypot(...head.moving) < AT_REST.speed ? this.resting + seconds : 0;
    const arrived = this.resting > AT_REST.seconds && !live;
    const placed = cut || (arrived && (!this.settled || apart(this.joint!, head.at) > MOVED));
    if (cut) this.settled = arrived;
    else if (placed) this.settled = true;
    if (!this.still) this.joint = this.ride(head, cut ? 0 : seconds);
    else if (placed) this.joint = head.at;
    const joint = this.joint!;

    const from = this.eyeAt(joint, this.gaze.yaw);
    const role = track?.role ?? "bench_0";
    const { gaze, ball } = lookOf(script, time, { role, eye: from, head });
    const { aspect } = this.camera;
    const metres = Math.hypot(joint[0], joint[2]);
    const fov = lensAt(metres, aspect, live && !this.still);
    this.lens = cut || this.still ? fov : ease(this.lens, fov, seconds / 2);
    const picture = { fov: this.lens, aspect, zoom: this.zoom };
    if (this.looking === "play") {
      const wanted =
        this.covered && this.canvas.clientWidth <= NARROW
          ? aboveCover(gaze, picture)
          : keepGround(gaze, zoomed(this.lens, this.zoom));
      if (cut) {
        this.gaze = wanted;
        this.turning = { yaw: 0, pitch: 0 };
      } else if (!this.still) {
        const pace = ball && nearEdge(from, this.gaze, ball, picture) ? HURRY : CALM;
        this.turnTo(wanted, { ...pace, dt: seconds });
      } else if (placed || this.refit) this.gaze = wanted;
    }
    this.refit = false;
    this.aim(this.eyeAt(joint, this.gaze.yaw));
    const near = !this.still || apart(joint, head.at) < CLEAR;
    const unseen = this.still || head.at[1] - joint[1] > IN_CHEST;
    this.own = track && near ? { track, unseen } : null;
  }

  private eyeAt(joint: Vec3, yaw: number): Vec3 {
    const [x, y, z] = joint;
    return [x + Math.sin(yaw) * EYES.ahead, y + EYES.up, z + Math.cos(yaw) * EYES.ahead];
  }

  /** One step of the view after the head, or straight there when no time has passed. */
  private ride({ at, feet }: HeadPlace, dt: number): Vec3 {
    this.carried = at.map((v, i) => {
      const real = v - feet[i];
      const was = this.carried[i];
      if (!dt || !was) return { value: real, speed: 0 };
      const { time, leash } = i === 1 ? BOB : SWAY;
      const next = glide(was, real, { time, dt });
      return { value: clamp(next.value, real - leash, real + leash), speed: next.speed };
    });
    return feet.map((v, i) => v + this.carried[i]!.value) as unknown as Vec3;
  }

  private turnTo(wanted: Gaze, how: { time: number; fastest: number; dt: number }): void {
    const { gaze, turning } = this;
    const yaw = glide({ value: 0, speed: turning.yaw }, shortest(wanted.yaw - gaze.yaw), how);
    const pitch = glide({ value: gaze.pitch, speed: turning.pitch }, wanted.pitch, how);
    this.gaze = { yaw: gaze.yaw + yaw.value, pitch: pitch.value };
    this.turning = { yaw: yaw.speed, pitch: pitch.speed };
  }

  private teamOf(script: PlayScript): 0 | 1 {
    const { choice } = this;
    const { battingTeam } = script.event;
    if (choice?.kind === "player") return choice.team;
    const bats = choice?.role === "batter" || choice?.role === "runner";
    return bats ? battingTeam : battingTeam === 0 ? 1 : 0;
  }

  private aim([x, y, z]: Vec3): void {
    const { camera } = this;
    const { yaw, pitch } = this.gaze;
    const flat = Math.cos(pitch);
    camera.position.set(x, y, z);
    camera.lookAt(x + Math.sin(yaw) * flat, y + Math.sin(pitch), z + Math.cos(yaw) * flat);
    camera.fov = zoomed(this.lens, this.zoom);
    camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    this.controls?.dispose();
    this.controls = null;
    this.choice = null;
    this.listeners.clear();
  }
}
