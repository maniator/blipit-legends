import type { Vec3 } from "@feat/broadcast/field/geometry";
import { sampleRoot } from "@feat/broadcast/timeline/sampling";
import type { PlayScript, Shot, ShotKind } from "@feat/broadcast/timeline/types";

import type { Framing } from "./shots";

/** Close cameras, which move round their subject when somebody stands in the way. */
const CLOSE: ReadonlySet<ShotKind> = new Set([
  "batter_close",
  "pitcher_close",
  "player_close",
  "face_close",
  "pitcher_profile",
]);
/** Other places to stand, in radians round the subject, nearest first. */
const SIDES = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.4, -1.4];
/** Metres the line of sight must clear anybody else by. */
const CLEAR = 0.75;

export const walkRound = (framing: Framing, angle: number): Framing => {
  if (!angle) return framing;
  const { position, target } = framing;
  const [x, z] = [position[0] - target[0], position[2] - target[2]];
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const moved: Vec3 = [target[0] + x * c + z * s, position[1], target[2] + z * c - x * s];
  return { ...framing, position: moved };
};

/** Metres on the ground between the line of sight and the nearest person who is not the subject. */
const elbowRoom = (
  others: PlayScript["actors"],
  { position, target }: Framing,
  time: number,
): number => {
  const [dx, dz] = [target[0] - position[0], target[2] - position[2]];
  const length = Math.hypot(dx, dz) || 1;
  const gaps = others
    .filter(({ visible }) => time >= visible[0] && time <= visible[1])
    .map((actor) => {
      const [x, z] = sampleRoot(actor, time).at;
      const along = ((x - position[0]) * dx + (z - position[2]) * dz) / length;
      const aside = ((x - position[0]) * dz - (z - position[2]) * dx) / length;
      return along > 0 && along < length ? Math.abs(aside) : Infinity;
    });
  return Math.min(Infinity, ...gaps);
};

/** How far round the subject to set up so that nobody gets in the way for the whole shot. */
export const clearSide = (
  { script, shot, until }: { script: PlayScript; shot: Shot; until: number },
  frame: (time: number) => Framing,
): number => {
  if (!CLOSE.has(shot.kind) || !shot.subject) return 0;
  const others = script.actors.filter(({ role }) => role !== shot.subject);
  const seconds = Math.min(until, script.duration) - shot.t;
  const moments = [0, 0.25, 0.5, 0.75, 1].map((k) => shot.t + seconds * k);
  const framings = moments.map(frame);
  const room = SIDES.map((side) =>
    Math.min(...framings.map((f, i) => elbowRoom(others, walkRound(f, side), moments[i]))),
  );
  const clear = room.findIndex((metres) => metres >= CLEAR);
  return SIDES[clear < 0 ? room.indexOf(Math.max(...room)) : clear];
};
