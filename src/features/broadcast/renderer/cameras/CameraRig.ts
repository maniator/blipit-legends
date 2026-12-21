import type { Vec3 } from "@feat/broadcast/field/geometry";
import { sampleActor, sampleBall, toWorld } from "@feat/broadcast/timeline/sampling";
import type { PlayScript, Shot, ShotKind } from "@feat/broadcast/timeline/types";
import type { PerspectiveCamera } from "three";

import type { ShotContext } from "./shots";
import { fovFor, frameShot } from "./shots";

export type CameraMode = "auto" | "free" | ShotKind;

interface View {
  script: PlayScript;
  time: number;
  replaying: boolean;
}

const REPLAY_ANGLES: ShotKind[] = ["behind_plate", "infield_action", "wide"];

const shotAt = ({ script, time }: View): Shot => {
  let current: Shot = script.shots[0] ?? { t: 0, kind: "center_field", subject: null };
  for (const shot of script.shots) {
    if (shot.t > time) break;
    current = shot;
  }
  return current;
};

/** Last moment the ball leaves the bat, if it does, so cameras know when to follow it. */
const contactTime = (script: PlayScript): number => {
  const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"));
  return contact ? contact.t : Infinity;
};

/** Cuts between shots and follows smoothly within one. */
export class CameraRig {
  private key = "";
  private target: [number, number, number] = [0, 1, 0];
  private fov = 30;
  private script: PlayScript | null = null;
  /** Distance to what the shot is about, for focusing the lens. */
  metres = 40;
  private contactAt = Infinity;

  constructor(private readonly camera: PerspectiveCamera) {}

  private context(view: View, shot: Shot): ShotContext {
    const { script, time } = view;
    if (script !== this.script) {
      this.script = script;
      this.contactAt = contactTime(script);
    }
    const ball = sampleBall(script, time);
    const actor = script.actors.find((a) => a.role === shot.subject);
    // The body, not the spot it is planned from: a batter stepping out leaves that behind.
    const frame = actor && sampleActor(actor, time);
    const body = frame && toWorld(frame.root, frame.scale, frame.pose.pelvis);
    const subject: Vec3 | null =
      shot.subject === "ball" ? ball : body ? [body[0], 0.9, body[2]] : null;
    return {
      subject,
      subjectYaw: frame?.root.yaw ?? 0,
      ball,
      ballLive: time > this.contactAt + 0.15,
      focus: shot.focus ?? null,
      battingTeam: script.event.battingTeam,
      upright: this.camera.aspect < 0.85,
    };
  }

  update(view: View, mode: CameraMode, dt: number): void {
    if (mode === "free") return;
    const directed = shotAt(view);
    let { kind } = directed;
    if (mode !== "auto") kind = mode;
    else if (view.replaying) kind = REPLAY_ANGLES[view.script.event.seq % REPLAY_ANGLES.length];
    const shot: Shot =
      view.replaying || mode !== "auto" ? { ...directed, kind, subject: "ball" } : directed;
    const { position, target, span, whole } = frameShot(kind, this.context(view, shot));

    const key = `${view.script.event.seq}:${view.replaying}:${mode}:${directed.t}:${kind}`;
    // The same camera carries on across plays instead of jumping to a new start.
    const cut = this.key.split(":").pop() !== kind || (key !== this.key && mode === "auto");
    this.key = key;
    const metres = Math.hypot(
      target[0] - position[0],
      target[1] - position[1],
      target[2] - position[2],
    );
    this.metres = metres;
    const fov = fovFor({ span, whole }, metres, this.camera.aspect);
    // Quick enough for a line drive, slow enough to look hand-operated.
    const k = cut ? 1 : 1 - Math.exp(-dt * 5.5);
    this.target = this.target.map((v, i) => v + (target[i] - v) * k) as [number, number, number];
    this.fov += (fov - this.fov) * (cut ? 1 : 1 - Math.exp(-dt * 3));
    this.camera.position.set(...(position as [number, number, number]));
    this.camera.lookAt(...this.target);
    if (this.camera.fov !== this.fov) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
