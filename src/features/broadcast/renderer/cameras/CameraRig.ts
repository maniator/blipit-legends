import { thrownPitch } from "@feat/broadcast/closePitch/thrownPitch";
import type { Vec3 } from "@feat/broadcast/field/geometry";
import { sampleRoot } from "@feat/broadcast/timeline/sampling";
import type { PlayScript, Shot, ShotKind } from "@feat/broadcast/timeline/types";
import type { PerspectiveCamera } from "three";

import { Operator } from "./operator";
import { fovFor } from "./shots";

export type CameraMode = "auto" | "free" | ShotKind;

interface View {
  script: PlayScript;
  time: number;
  replaying: boolean;
  /** Seconds since this script or clip came on. */
  elapsed?: number;
  /** The last moment a clip shows. */
  until?: number;
  /** One camera for a whole clip, instead of any other. */
  shot?: Omit<Shot, "t">;
}

/** A clip's own camera, set up for the moment the clip starts. */
const clipShot = ({ script, shot, time, elapsed = time }: View): Shot | null => {
  if (!shot) return null;
  // Rounded, or the start would creep with every frame and look like a new shot.
  const t = Math.round((time - elapsed) * 1000) / 1000;
  const pitch = shot.kind === "plate_zone" && thrownPitch(script);
  const batter = script.actors.find(({ role }) => role === "batter");
  if (!pitch || !batter) return { ...shot, t };
  // The hitter's side of the plate, and how far off it the pitch was, decide the framing.
  return { ...shot, t, focus: sampleRoot(batter, t).at, pitchX: pitch.at(pitch.cross)[0] };
};

const REPLAY_ANGLES: ShotKind[] = ["behind_plate", "infield_action", "infield_high"];
/** Seconds a camera that stays on air takes to come back to the next pitch. */
const RETURN = 1.6;

/** Picture heights a camera on air may swing to its next subject. Any farther, and it is a cut. */
const SHORT_SWING = 1.5;

/** Metres a camera can shift between two pictures and still be the same camera. */
const ONE_CAMERA = 1.5;

/**
 * Nobody holds a long lens perfectly still. A slow wander, as a share of the picture's height, and
 * a breath of zoom. The pitching camera is locked off, so it hardly moves.
 */
const WANDER = { hand: 0.011, locked: 0.0015, breath: 0.012 };
const LOCKED: ReadonlySet<ShotKind> = new Set([
  "center_field",
  "plate_zone",
  "scoreboard",
  "skyline",
]);

const wander = (time: number, seed: number): readonly [x: number, y: number, zoom: number] => [
  Math.sin(time * 0.83 + seed) * 0.6 + Math.sin(time * 1.91 + seed * 2.3) * 0.4,
  Math.sin(time * 0.67 + seed * 1.7) * 0.6 + Math.sin(time * 2.13 + seed) * 0.4,
  Math.sin(time * 0.41 + seed * 0.6),
];

/** The picture a script has on the air at `time`, and when the next one replaces it. */
export const onAir = (script: PlayScript, time: number): { shot: Shot; until: number } => {
  let shot: Shot = script.shots[0] ?? { t: 0, kind: "center_field", subject: null };
  for (const next of script.shots) {
    if (next.t > time) break;
    shot = next;
  }
  return { shot, until: script.shots.find(({ t }) => t > shot.t)?.t ?? Infinity };
};

/** Cuts between shots and follows smoothly within one. */
export class CameraRig {
  private kind: ShotKind | null = null;
  private place: Vec3 | null = null;
  private operator: Operator | null = null;
  /** Aim x, y, z and lens angle on screen now. */
  private aim = [0, 1, 0, 30];
  /** How far the aim still is from where it should be, after a jump in what it follows. */
  private drift = [0, 0, 0, 0];
  private returning = 0;
  /** Seconds this camera's operator has been holding it, across plays but not across pauses. */
  private held = 0;
  private last: { script: PlayScript; time: number } | null = null;
  /** For viewers who asked for less motion. */
  steady = false;
  /** Distance to what the shot is about, for focusing the lens. */
  metres = 40;

  constructor(private readonly camera: PerspectiveCamera) {}

  update(view: View, mode: CameraMode, dt: number): void {
    if (mode === "free") return;
    const { script, time, replaying } = view;
    const own = mode === "auto" ? clipShot(view) : null;
    const live = onAir(script, time);
    const directed = own ?? live.shot;
    const directing = own !== null || (mode === "auto" && !replaying);
    let { kind } = directed;
    if (mode !== "auto") kind = mode;
    else if (!directing) kind = REPLAY_ANGLES[script.event.seq % REPLAY_ANGLES.length];
    // Someone else's idea of a close-up or a slow push says nothing about this camera.
    const shot: Shot = directing ? directed : { t: directed.t, kind, subject: "ball" };

    const upright = this.camera.aspect < 0.85;
    // A clip ends where it ends, whatever was on the air when.
    const until = own ? (view.until ?? Infinity) : directing ? live.until : Infinity;
    const assignment = {
      script,
      shot,
      until,
      upright,
      fresh: directing,
      again: replaying,
    };
    const handover = !this.operator?.serves(assignment);
    if (!this.operator || handover) this.operator = new Operator(assignment);
    const framing = this.operator.at(time);
    const { position, target } = framing;
    this.metres = Math.hypot(...target.map((v, axis) => v - position[axis]));
    const wanted = [...target, fovFor(framing, this.metres, this.camera.aspect)];

    // The same camera swings round to its next subject; any other is a cut.
    const moved = this.place && Math.hypot(...position.map((v, axis) => v - this.place![axis]));
    if (kind !== this.kind || moved === null || moved > ONE_CAMERA) this.returning = 0;
    else if (handover) {
      this.drift = this.aim.map((v, i) => v - wanted[i]);
      const picture =
        2 * Math.tan((Math.max(this.aim[3], wanted[3]) * Math.PI) / 360) * this.metres;
      this.returning = Math.hypot(...this.drift.slice(0, 3)) < SHORT_SWING * picture ? 1 : 0;
    }
    this.kind = kind;
    this.place = position;
    this.returning = Math.max(0, this.returning - dt / RETURN);
    const left = this.returning * this.returning * (3 - 2 * this.returning);
    this.aim = wanted.map((v, i) => v + this.drift[i] * left);

    const [x, y, z] = this.aim;
    const loose = LOCKED.has(kind) ? WANDER.locked : WANDER.hand;
    if (this.last?.script !== script || this.last.time !== time) this.held += dt;
    this.last = { script, time };
    const [aside, up, zoom] = this.steady ? [0, 0, 0] : wander(this.held, kind.length);
    const fov = this.aim[3] * (1 + zoom * WANDER.breath * (loose / WANDER.hand));
    const [dx, dz] = [x - position[0], z - position[2]];
    const ground = Math.max(1e-3, Math.hypot(dx, dz));
    // Picture heights, turned into metres where the camera is looking.
    const metres = 2 * Math.tan((fov * Math.PI) / 360) * Math.hypot(ground, y - position[1]);
    this.camera.position.set(...(position as [number, number, number]));
    this.camera.lookAt(
      x - (dz / ground) * aside * loose * metres,
      y + up * loose * metres,
      z + (dx / ground) * aside * loose * metres,
    );
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
