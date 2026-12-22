import { closeLookOf } from "@feat/broadcast/closePitch/closeLook";
import type { ThrownPitch } from "@feat/broadcast/closePitch/thrownPitch";
import { thrownPitch } from "@feat/broadcast/closePitch/thrownPitch";
import { BALL_RADIUS } from "@feat/broadcast/field/geometry";
import type { PlayScript } from "@feat/broadcast/timeline/types";

import type { CameraMode } from "../cameras/CameraRig";
import { onAir } from "../cameras/CameraRig";

/** What the scene is about to show. */
export interface ZoneFrame {
  script: PlayScript;
  time: number;
  replaying: boolean;
  /** Set for clips: seconds of play this one has shown, and its last moment. */
  elapsed?: number;
  until?: number;
  /** A clip that wants the zone. */
  zone?: boolean;
  /** This live play is going to be cut away from, to be shown again. */
  shownAgain?: boolean;
  /** Seconds of play in each second of the viewer's. */
  rate?: number;
}

/** What to draw of the strike zone in one picture. */
export interface ZoneShow {
  pitch: ThrownPitch;
  opacity: number;
  /** The trail runs from the hand to where the ball is at this moment. Null for none. */
  head: number | null;
  /** What the pitch was, once it is there to be seen. */
  verdict: "strike" | "ball" | null;
}

interface Watching {
  /** Who picks the camera. Null for viewers in a seat, who see no television graphics. */
  mode: CameraMode | null;
  /** For viewers who asked for less motion: no fades, and no trail that grows. */
  calm: boolean;
}

/** Seconds of the viewer's that the zone takes to come and go. */
const FADE = { in: 0.18, out: 0.25 };
/** Seconds of the viewer's below which a look at the zone would only be a flash. */
const WORTH_IT = 0.8;
/** Moments this close are the same one. */
const SAME = 1e-4;

/** A strike touches the box and a ball doesn't. */
export const touchesZone = ({ at, cross, zone }: ThrownPitch): boolean => {
  const [x, y] = at(cross);
  return (
    x >= zone.left - BALL_RADIUS &&
    x <= zone.right + BALL_RADIUS &&
    y >= zone.bottom - BALL_RADIUS &&
    y <= zone.top + BALL_RADIUS
  );
};

/** The picture rounds a pitch off by a millimetre at most, so what the engine recorded goes first. */
const verdictOf = ({ event }: PlayScript, pitch: ThrownPitch): "strike" | "ball" =>
  closeLookOf(event)?.truth ?? (touchesZone(pitch) ? "strike" : "ball");

/** In a replay the ball draws its own way, and the verdict waits until it is there. */
const inReplay = (
  { script, time, elapsed = 0, rate = 1 }: ZoneFrame,
  calm: boolean,
): ZoneShow | null => {
  const pitch = thrownPitch(script);
  if (!pitch) return null;
  const there = time >= pitch.cross - SAME;
  const thrown = time > pitch.release && (there || !calm);
  return {
    pitch,
    opacity: calm ? 1 : Math.min(1, elapsed / rate / FADE.in),
    head: thrown ? Math.min(time, pitch.cross) : null,
    verdict: there ? verdictOf(script, pitch) : null,
  };
};

/**
 * Over the live picture, after the call and before the cut. Not for a pitch that is about to be
 * shown again: the zone would answer the question before the announcers have asked it.
 */
const glance = (
  { script, time, rate = 1, shownAgain }: ZoneFrame,
  calm: boolean,
): ZoneShow | null => {
  // Any sooner and it would give the call away.
  if (shownAgain || time < script.revealAt || closeLookOf(script.event)?.about !== "call")
    return null;
  const pitch = thrownPitch(script);
  const { shot, until } = onAir(script, time);
  if (!pitch || shot.kind !== "center_field") return null;
  const from = Math.max(script.revealAt, pitch.cross, shot.t);
  const to = Math.min(until, script.duration);
  if (time < from || time >= to || (to - from) / rate < WORTH_IT) return null;
  const come = (time - from) / rate / FADE.in;
  const go = (to - time) / rate / FADE.out;
  return {
    pitch,
    opacity: calm ? 1 : Math.min(1, come, go),
    head: pitch.cross,
    verdict: verdictOf(script, pitch),
  };
};

/** The strike zone belongs to the television cameras. Null when there is nothing to draw. */
export const zoneShow = (frame: ZoneFrame, { mode, calm }: Watching): ZoneShow | null => {
  if (mode !== "auto") return null;
  const show = frame.zone
    ? inReplay(frame, calm)
    : frame.replaying || frame.until !== undefined
      ? null
      : glance(frame, calm);
  return show && show.opacity > 0 ? show : null;
};
