import { pick, seedOf } from "../renderer/ballpark/variety";
import type { Sponsor } from "../timeline/commercials";
import { drawCaps } from "./caps";
import { drawBrightwater } from "./commercials/brightwater";
import { drawGumlark } from "./commercials/gumlark";
import { drawKestrel } from "./commercials/kestrel";
import type { Beats, Canvas, Commercial } from "./commercials/types";
import { drawVerticopolis } from "./commercials/verticopolis";
import { drawWhistlestop } from "./commercials/whistlestop";
import { drawYourAdHere } from "./commercials/yourAdHere";
import { drawDerby } from "./derby";
import { clamp } from "./ease";
import type { ShowFrame, ShowKind } from "./types";

export type { Beats } from "./commercials/types";
export type { ShowFrame, ShowKind } from "./types";

/** The narrowest and shortest layouts the shows are drawn for. */
const LOW = 432;
const NARROW = 760;

/** Which show a seed gets: the derby about two times in three. */
export const showFor = (seed: string): ShowKind =>
  pick(seedOf(seed), 0, 30) < 2 / 3 ? "derby" : "caps";

/** Lays a stage of the shows' own units over the whole canvas and draws on it. */
const onStage = (
  g: CanvasRenderingContext2D,
  { width, height }: Pick<ShowFrame, "width" | "height">,
  draw: (canvas: Canvas) => void,
): void => {
  if (!(width > 0 && height > 0)) return;
  const scale = Math.min(height / LOW, width / NARROW);
  g.save();
  g.beginPath();
  g.rect(0, 0, width, height);
  g.clip();
  g.scale(scale, scale);
  draw({ g, wide: width / scale, high: height / scale });
  g.restore();
};

/** Draws one moment of the show over the whole canvas. */
export const drawShow = (g: CanvasRenderingContext2D, frame: ShowFrame): void => {
  const duration = clamp(frame.duration, 4, 60);
  const time = clamp(frame.time, 0, duration);
  onStage(g, frame, (canvas) => {
    const stage = { ...canvas, frame };
    if (showFor(frame.seed) === "derby") drawDerby(stage, time, duration);
    else drawCaps(stage, time, duration);
  });
};

export interface CommercialFrame {
  width: number;
  height: number;
  /** Seconds since the reader began. */
  time: number;
  beats: Beats;
}

const COMMERCIALS: Record<Sponsor, Commercial> = {
  whistlestop: drawWhistlestop,
  brightwater: drawBrightwater,
  kestrel: drawKestrel,
  verticopolis: drawVerticopolis,
  gumlark: drawGumlark,
  your_ad_here: drawYourAdHere,
};

/** When each one's lines begin as the announcers recorded them, for a screen that nobody cues. */
export const RECORDED: Record<Sponsor, Beats> = {
  whistlestop: { asks: 3.9, answers: 4.9, punch: 6.8 },
  brightwater: { asks: 2.75, answers: 4.3, punch: 4.5 },
  kestrel: { asks: 2.75, answers: 3.7, punch: 3.9 },
  verticopolis: { asks: 4, answers: 5.75, punch: 6.6 },
  gumlark: { asks: 2.9, answers: 4.1, punch: 5 },
  your_ad_here: { asks: 2.2, answers: 3.3, punch: 3.5 },
};

/** Draws one moment of a sponsor's joke commercial over the whole canvas. */
export const drawCommercial = (
  g: CanvasRenderingContext2D,
  sponsor: Sponsor,
  { time, beats, ...size }: CommercialFrame,
): void => onStage(g, size, (stage) => COMMERCIALS[sponsor](stage, time, beats));
