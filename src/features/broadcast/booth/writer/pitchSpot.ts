import type { CloseLook } from "@feat/broadcast/closePitch/closeLook";
import { edgeOf } from "@feat/broadcast/closePitch/closeLook";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { PitchSpot } from "./context";
import { CLAIMS } from "./phrases/pitches";

/** All in half zones from the edge: the heart of the zone, near an edge, in the dirt, and way off. */
const HEART = -0.6;
const NEAR = 0.25;
const DIRT = 1.2;
const WAY_OFF = 0.5;

/** What a call may say about where a pitch was. */
export interface Whereabouts {
  /** Undefined where nothing is known, or nothing should be said. */
  spot?: PitchSpot;
  dirt: boolean;
  corner: boolean;
  /** Whether what this template says about the pitch is so. */
  allows(template: string): boolean;
}

const UNKNOWN: Whereabouts = { dirt: false, corner: false, allows: () => true };

/**
 * `reserved` when somebody is about to give an opinion of the pitch or it will be shown again.
 * Then the call says what the umpire said and no more.
 */
export const whereabouts = (
  event: PitchEvent,
  close: CloseLook | undefined,
  reserved: boolean,
): Whereabouts => {
  const { recorded, after } = event;
  if (!recorded) return UNKNOWN;
  if (reserved) return { ...UNKNOWN, allows: (template) => !(template in CLAIMS) };
  const { spot: at } = recorded.flight;
  const off = Math.max(Math.abs(at.x), Math.abs(at.y)) - 1;
  const edge = edgeOf(at, after.atBatPitches?.at(-1)?.batterSide === "L" ? "L" : "R");
  const near = Math.abs(off) <= NEAR;
  const truth = off > 0 ? "ball" : "strike";
  const { call } = recorded;
  const taken = call === "ball" || call === "calledStrike";
  // Nobody names the place of a pitch that was not what it was called, or did not look like it.
  const called = call === "ball" ? "ball" : "strike";
  const doubted = taken && close !== undefined && ![called, "unsure"].includes(close.walt);
  const isSure =
    !doubted && (!taken || called === truth) && (call !== "hitBatter" || off > WAY_OFF);
  const spot = !isSure ? undefined : off <= HEART ? "middle" : off >= -NEAR ? edge : undefined;
  const isSo = {
    missed: off > 0,
    justMissed: off > 0 && near && close?.walt !== "strike",
    wanted: near && close?.walt !== "ball",
    inThere: off <= 0,
    chased: off > 0,
  };
  return {
    ...(spot ? { spot } : {}),
    dirt: spot === "low" && off >= DIRT,
    corner: near && (spot === "inside" || spot === "outside"),
    allows: (template) => !(template in CLAIMS) || isSo[CLAIMS[template]],
  };
};
