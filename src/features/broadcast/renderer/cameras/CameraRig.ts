import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { PlayScript, Shot, ShotKind } from "@feat/broadcast/timeline/types";
import type { PerspectiveCamera } from "three";

import { Operator } from "./operator";
import { fovFor } from "./shots";

export type CameraMode = "auto" | "free" | ShotKind;

interface View {
  script: PlayScript;
  time: number;
  replaying: boolean;
}

const REPLAY_ANGLES: ShotKind[] = ["behind_plate", "infield_action", "infield_high"];
/** Seconds a camera that stays on air takes to come back to the next pitch. */
const RETURN = 1.6;

/** Metres a camera can shift between two pictures and still be the same camera. */
const ONE_CAMERA = 1.5;

const shotAt = ({ script, time }: View): Shot => {
  let current: Shot = script.shots[0] ?? { t: 0, kind: "center_field", subject: null };
  for (const shot of script.shots) {
    if (shot.t > time) break;
    current = shot;
  }
  return current;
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
  /** Distance to what the shot is about, for focusing the lens. */
  metres = 40;

  constructor(private readonly camera: PerspectiveCamera) {}

  update(view: View, mode: CameraMode, dt: number): void {
    if (mode === "free") return;
    const { script, time, replaying } = view;
    const directed = shotAt(view);
    const directing = mode === "auto" && !replaying;
    let { kind } = directed;
    if (mode !== "auto") kind = mode;
    else if (replaying) kind = REPLAY_ANGLES[script.event.seq % REPLAY_ANGLES.length];
    const shot: Shot = directing ? directed : { ...directed, kind, subject: "ball" };

    const upright = this.camera.aspect < 0.85;
    const until = script.shots.find(({ t }) => t > directed.t)?.t ?? Infinity;
    const assignment = {
      script,
      shot,
      until: directing ? until : Infinity,
      upright,
      fresh: directing,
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
      this.returning = 1;
    }
    this.kind = kind;
    this.place = position;
    this.returning = Math.max(0, this.returning - dt / RETURN);
    const left = this.returning * this.returning * (3 - 2 * this.returning);
    this.aim = wanted.map((v, i) => v + this.drift[i] * left);

    const [x, y, z, fov] = this.aim;
    this.camera.position.set(...(position as [number, number, number]));
    this.camera.lookAt(x, y, z);
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
