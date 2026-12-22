import { pick, seedOf } from "../renderer/ballpark/variety";
import { drawCaps } from "./caps";
import { drawDerby } from "./derby";
import { clamp } from "./ease";
import type { ShowFrame, ShowKind } from "./types";

export type { ShowFrame, ShowKind } from "./types";

/** The narrowest and shortest layouts the shows are drawn for. */
const LOW = 432;
const NARROW = 760;

/** Which show a seed gets: the derby about two times in three. */
export const showFor = (seed: string): ShowKind =>
  pick(seedOf(seed), 0, 30) < 2 / 3 ? "derby" : "caps";

/** Draws one moment of the show over the whole canvas. */
export const drawShow = (g: CanvasRenderingContext2D, frame: ShowFrame): void => {
  const { width, height } = frame;
  if (!(width > 0 && height > 0)) return;
  const duration = clamp(frame.duration, 4, 60);
  const time = clamp(frame.time, 0, duration);
  const scale = Math.min(height / LOW, width / NARROW);
  const stage = { g, wide: width / scale, high: height / scale, frame };
  g.save();
  g.beginPath();
  g.rect(0, 0, width, height);
  g.clip();
  g.scale(scale, scale);
  if (showFor(frame.seed) === "derby") drawDerby(stage, time, duration);
  else drawCaps(stage, time, duration);
  g.restore();
};
