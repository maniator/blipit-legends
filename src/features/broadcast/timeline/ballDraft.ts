import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { flightPosition } from "@blipit/scene3d/timeline/ballistics";
import type { HandKind } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, BallSegment, PitchGrip } from "@blipit/scene3d/timeline/types";

import { FOREVER } from "./actorDraft";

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

  hold(t0: number, by: ActorRole, hand: HandKind, grip?: PitchGrip): void {
    this.close(t0);
    this.segments.push({ t0, t1: FOREVER, kind: "held", by, hand, ...(grip && { grip }) });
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
