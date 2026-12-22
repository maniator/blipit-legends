import type { Vec3 } from "@feat/broadcast/field/geometry";

import { flightPosition } from "./ballistics";
import type { HandKind } from "./sampling";
import type { ActorRole, BallSegment } from "./types";

/** Longer than any script: held or lying there until something else happens. */
const FOREVER = 1e6;

/** Where one ball is, written from first to last. Later calls end whatever was going on. */
export class BallDraft {
  segments: BallSegment[] = [];

  private close(t: number): void {
    this.segments = this.segments
      .filter((s) => s.t0 < t - 1e-6)
      .map((s) => {
        if (s.t1 <= t) return s;
        // Same trajectory, ended early: the end point moves along the path already flown.
        return s.kind === "flight" ? { ...s, t1: t, to: flightPosition(s, t) } : { ...s, t1: t };
      });
  }

  /** Out of the picture from here on. */
  end(t: number): void {
    this.close(t);
  }

  hold(t0: number, by: ActorRole, hand: HandKind): void {
    this.close(t0);
    this.segments.push({ t0, t1: FOREVER, kind: "held", by, hand });
  }

  fly(...segments: BallSegment[]): void {
    this.close(segments[0].t0);
    this.segments.push(...segments);
  }

  dead(t0: number, at: Vec3): void {
    this.close(t0);
    this.segments.push({ t0, t1: FOREVER, kind: "dead", at });
  }
}
