import type { IdleKind } from "@feat/broadcast/motion";
import { planIdle } from "@feat/broadcast/motion";

import type { ActorRole, ActorSegment, ActorTrack } from "./types";

/** Turns standing around into what ballplayers do while they stand around. */

export type Span = readonly [from: number, to: number];

/** Shorter waits than this are only ever a breath between two movements. */
const WORTH_FILLING = 1.6;

const kindFor = (role: ActorRole): IdleKind => {
  if (role === "P") return "pitcher";
  if (role === "LF" || role === "CF" || role === "RF") return "outfielder";
  if (role === "ump_plate") return "umpire_plate";
  if (role.startsWith("ump_")) return "umpire_base";
  if (["C", "1B", "2B", "3B", "SS"].includes(role)) return "infielder";
  return "runner";
};

/** What someone holding a bat does instead: the bat rests on a shoulder, never in the hip. */
const withBat = (role: ActorRole): IdleKind => (role === "on_deck" ? "on_deck" : "batter");

/** Cuts a segment at a time without changing what is seen on either side of the cut. */
const split = (segment: ActorSegment, t: number): ActorSegment[] =>
  t <= segment.t0 || t >= segment.t1
    ? [segment]
    : [
        { ...segment, t1: t },
        { ...segment, t0: t, offset: segment.offset + (t - segment.t0) },
      ];

const fill = (track: ActorTrack, segment: ActorSegment, seed: string): ActorSegment[] => {
  const armed = segment.motion === "bat_rest";
  const kind = armed ? withBat(track.role) : kindFor(track.role);
  const who = `${track.playerId ?? track.role}:${seed}:${segment.t0.toFixed(1)}`;
  return planIdle(kind, who, segment.t0, segment.t1).map(({ motion, t0, t1, offset, style }) => ({
    motion,
    t0,
    t1,
    offset,
    params: { ...segment.params, style },
  }));
};

/**
 * `quiet` are the times nothing is at stake: before the pitcher comes set and once the play is
 * over. While the ball is live, whoever stands still is watching it.
 */
export const fillWaits = (
  track: ActorTrack,
  { quiet, seed, duration }: { quiet: readonly Span[]; seed: string; duration: number },
): ActorTrack => {
  const batUntil = track.equipment.batUntil ?? -1;
  const segments = track.segments
    .flatMap((segment) => split(segment, batUntil))
    .map((segment): ActorSegment => {
      if (segment.t0 >= batUntil) return segment;
      if (segment.motion === "stand") return { ...segment, motion: "bat_rest", offset: 0 };
      return segment.motion === "walk" ? { ...segment, motion: "bat_walk" } : segment;
    })
    .flatMap((segment) => {
      if (segment.motion !== "stand" && segment.motion !== "bat_rest") return [segment];
      const edges = [...quiet.flat(), duration];
      const pieces = edges.reduce((parts, t) => parts.flatMap((p) => split(p, t)), [segment]);
      return pieces.flatMap((piece) => {
        const calm = quiet.some(([from, to]) => piece.t0 >= from - 1e-6 && piece.t1 <= to + 1e-6);
        return calm && piece.t1 - piece.t0 >= WORTH_FILLING ? fill(track, piece, seed) : [piece];
      });
    });
  return { ...track, segments };
};
