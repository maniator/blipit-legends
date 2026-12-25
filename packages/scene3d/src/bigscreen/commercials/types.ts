import type { Stage } from "../types";

/** A stage without a ballpark: a commercial is the same in every one. */
export type Canvas = Omit<Stage, "frame">;

/** Seconds into a commercial when its lines begin. The reader opens at 0. */
export interface Beats {
  /** The partner asks. */
  asks: number;
  /** The reader answers. */
  answers: number;
  /** The words of the answer that carry the joke. */
  punch: number;
}

export type Commercial = (canvas: Canvas, time: number, beats: Beats) => void;
