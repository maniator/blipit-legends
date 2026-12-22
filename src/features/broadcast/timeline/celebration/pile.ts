import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { yawToward } from "@blipit/scene3d/field/geometry";
import type { Shot } from "@blipit/scene3d/timeline/types";

import type { ActorDraft } from "../actorDraft";
import type { ScriptDraft } from "../scriptDraft";
import { goIn } from "./teammates";

export const TEAM_SIZE = 11;
/** Seconds they jump up and down together. */
export const PILE = 14;
/** As fast as people come out of a dugout when the game is won. */
export const FLOOD = 6;
/** Seconds after the news that the picture goes to the dugout. */
export const CUT = 1.2;
/** They wait in a half ring that leaves the line from third base open. */
export const waitingSpot = (n: number, count: number, middle: GroundPoint): GroundPoint => {
  const open = Math.atan2(-1, -1);
  const angle = open + Math.PI + ((n + 0.5) / count - 0.5) * Math.PI * 1.35;
  const radius = [2.1, 2.9, 2.4, 3.2][n % 4];
  return [middle[0] + Math.sin(angle) * radius, middle[1] + Math.cos(angle) * radius];
};

/** Nobody goes on celebrating for ever: arms round shoulders and in, a few at a time. */
export const breakUp = (people: readonly ActorDraft[], t: number): void =>
  people.forEach((actor, i) => goIn(actor, t + 1 + ((i * 5) % 7) * 0.9, 1.5));

/** Umpires get out of the way of a crowd at the plate. */
export const clearPlate = (
  draft: ScriptDraft,
  to: GroundPoint,
  [from, until]: readonly [number, number] = [4, 10],
): void => {
  draft.actors.get("ump_plate")?.go({
    t0: draft.revealAt + from,
    t1: draft.revealAt + until,
    via: [to],
    yaw: yawToward(to, [0, 0]),
  });
};

export const roar = (draft: ScriptDraft, t: number, team: 0 | 1): void =>
  draft.cue({ t, kind: "crowd", reaction: "roar", intensity: 1, favors: team });

/** Seconds. */
const BLINK = 0.7;

/** These pictures instead of whatever was planned from `t` on. */
export const recut = (draft: ScriptDraft, t: number, shots: readonly Shot[]): void => {
  // A picture that has only just come up gives way: nobody wants to see it for a blink.
  const kept = draft.shots.filter((shot, i) => shot.t < t - (i ? BLINK : 0));
  draft.shots.splice(0, Infinity, ...kept, ...shots);
};
