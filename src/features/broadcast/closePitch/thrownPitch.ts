import type { Vec3 } from "@feat/broadcast/field/geometry";
import { CONTACT_Z, type ZoneBox, zoneBox } from "@feat/broadcast/field/strikeZone";
import { flightPosition } from "@feat/broadcast/timeline/ballistics";
import type { BallSegment, PlayScript } from "@feat/broadcast/timeline/types";

/** A pitch as the picture has it, for drawing its way to the plate. */
export interface ThrownPitch {
  release: number;
  /** When it gets to the zone. */
  cross: number;
  /** Where it is, from release to `cross`. */
  at: (t: number) => Vec3;
  zone: ZoneBox;
}

type Flight = Extract<BallSegment, { kind: "flight" }>;

const known = new WeakMap<PlayScript, ThrownPitch | null>();

const find = ({ event, ball, actors }: PlayScript): ThrownPitch | null => {
  const batter = actors.find(({ role }) => role === "batter");
  if (event.kind !== "pitch" || !batter) return null;
  const path = ball.find(
    (segment): segment is Flight =>
      segment.kind === "flight" && segment.from[2] < -10 && segment.to[2] >= CONTACT_Z,
  );
  if (!path) return null;
  // It always gets nearer, so halving finds the moment.
  let [before, after] = [path.t0, path.t1];
  for (let i = 0; i < 30; i++) {
    const middle = (before + after) / 2;
    if (flightPosition(path, middle)[2] < CONTACT_Z) before = middle;
    else after = middle;
  }
  return {
    release: path.t0,
    cross: after,
    at: (t) => flightPosition(path, Math.max(path.t0, Math.min(after, t))),
    zone: zoneBox(batter.physique.height),
  };
};

/** The pitch of a play, or null when none got to the plate. */
export const thrownPitch = (script: PlayScript): ThrownPitch | null => {
  if (!known.has(script)) known.set(script, find(script));
  return known.get(script) ?? null;
};
