/** Shows planned plays in the real ballpark, one requested moment at a time. Driven by `shoot.mjs`. */
import { BroadcastScene } from "@blipit/broadcast/renderer/scene/BroadcastScene";
import { teamLooks } from "@blipit/broadcast/renderer/scene/teamLooks";
import type { PlayScript } from "@blipit/broadcast/timeline/playScript";
import { createBallpark } from "@blipit/scene3d/renderer/ballpark";
import { loadCharacterLibrary } from "@blipit/scene3d/renderer/characters";
import type { QualityLevel } from "@blipit/scene3d/renderer/types";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole } from "@blipit/scene3d/timeline/types";
import type { PerspectiveCamera } from "three";

import { recordSound } from "./sound";

/** Stand this far from someone and look at them, instead of using the broadcast's own camera. */
export interface Close {
  role: ActorRole;
  /** Degrees round from the way they face, distance, height of the lens and of its target. */
  angle: number;
  metres: number;
  height: number;
  aim: number;
  fov: number;
}

/** A camera that stays where it is, such as somebody's eyes in the stands. */
export interface Fixed {
  eye: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
}

let scene: BroadcastScene;
let close: Close | Fixed | null = null;

const aimAt = (
  camera: PerspectiveCamera,
  script: PlayScript,
  time: number,
  shot: Close | Fixed,
): void => {
  if ("eye" in shot) {
    camera.position.set(...shot.eye);
    camera.lookAt(...shot.target);
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    return;
  }
  const track = script.actors.find((actor) => actor.role === shot.role);
  if (!track) return;
  // The body, because a motion may carry it away from its spot on the path.
  const { root, scale, pose } = sampleActor(track, time);
  const [x, , z] = toWorld(root, scale, pose.pelvis);
  const at = [x, z];
  // Fixed for the whole clip, so the player moves and the camera does not.
  const { yaw } = sampleRoot(track, 0);
  const angle = yaw + (shot.angle * Math.PI) / 180;
  camera.position.set(
    at[0] + Math.sin(angle) * shot.metres,
    shot.height,
    at[1] + Math.cos(angle) * shot.metres,
  );
  camera.lookAt(at[0], shot.aim, at[1]);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
};

const api = {
  open: async (script: PlayScript, quality: QualityLevel, w: number, h: number) => {
    const canvas = document.querySelector("canvas")!;
    scene = await BroadcastScene.create(
      {
        canvas,
        quality,
        timeOfDay: "day",
        looks: teamLooks(script.event.before),
        identity: "motion-check",
        baseUrl: "/",
        reducedMotion: false,
        signal: new AbortController().signal,
        onContextLost: () => console.error("context lost"),
      },
      { loadCharacterLibrary, createBallpark },
    );
    scene.resize(w, h);
    const { rig } = scene as unknown as { rig: { update: (...args: never[]) => void } };
    const usual = rig.update.bind(rig);
    rig.update = (...args: never[]) => {
      const [{ script: playing, time }] = args as unknown as [{ script: PlayScript; time: number }];
      if (close) aimAt(scene.camera, playing, time, close);
      else usual(...args);
    };
  },
  /** Tells the ballpark what the broadcast would have told it since the last picture. */
  hear: (script: PlayScript, from: number, to: number): void => {
    const { event, revealAt, cues } = script;
    const { teams, score, inning, balls, strikes, outs } =
      to >= revealAt ? event.after : event.before;
    const half = event.before.atBat;
    const [away, home] = teams;
    scene.setScoreboard({ away, home, score, inning, half, balls, strikes, outs });
    for (const cue of cues)
      if (cue.kind === "crowd" && cue.t > from && cue.t <= to)
        scene.react(cue.reaction, cue.intensity, cue.favors);
  },
  sound: recordSound,
  frame: (script: PlayScript, time: number, dt: number, shot: Close | Fixed | null): string => {
    close = shot;
    api.hear(script, time - dt, time);
    while (scene.prepare(script));
    scene.render({ script, time, replaying: false }, "auto" as never, dt);
    return document.querySelector("canvas")!.toDataURL("image/jpeg", 0.9);
  },
};
export type PlayApi = typeof api;
Object.assign(window, { plays: api });
