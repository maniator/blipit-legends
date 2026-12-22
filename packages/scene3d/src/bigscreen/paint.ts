import { clamp } from "./ease";

export const INK = "#1c1530";

export type Point = readonly [number, number];
type Trace = (g: CanvasRenderingContext2D) => void;

export interface Part {
  trace: Trace;
  color: string;
  /** Set for a limb: the trace is a line this thick instead of a filled shape. */
  line?: number;
}

export const oval =
  (x: number, y: number, rx: number, ry = rx, turn = 0): Trace =>
  (g) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  };

const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** A soft closed shape pulled toward each point in turn. */
export const blob =
  (...points: Point[]): Trace =>
  (g) => {
    g.beginPath();
    points.forEach((point, i) => {
      const end = middle(point, points[(i + 1) % points.length] as Point);
      if (i === 0) g.moveTo(...middle(points[points.length - 1] as Point, point));
      g.quadraticCurveTo(point[0], point[1], end[0], end[1]);
    });
    g.closePath();
  };

export const polygon =
  (...points: Point[]): Trace =>
  (g) => {
    g.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
  };

export const bend =
  (from: Point, via: Point, to: Point): Trace =>
  (g) => {
    g.beginPath();
    g.moveTo(...from);
    g.quadraticCurveTo(via[0], via[1], to[0], to[1]);
  };

export const fill = (g: CanvasRenderingContext2D, color: string, trace: Trace): void => {
  g.fillStyle = color;
  trace(g);
  g.fill();
};

export const stroke = (
  g: CanvasRenderingContext2D,
  color: string,
  thick: number,
  trace: Trace,
): void => {
  g.strokeStyle = color;
  g.lineWidth = thick;
  g.lineCap = "round";
  g.lineJoin = "round";
  trace(g);
  g.stroke();
};

/** Outlines all parts first and fills them after, so touching parts share one clean contour. */
export const ink = (g: CanvasRenderingContext2D, parts: readonly Part[], edge = 5): void => {
  for (const { trace, line = 0 } of parts) stroke(g, INK, line + edge * 2, trace);
  for (const { trace, color, line } of parts) {
    if (line) stroke(g, color, line, trace);
    else fill(g, color, trace);
  }
};

/** Shading that stays inside a shape. */
export const within = (g: CanvasRenderingContext2D, trace: Trace, draw: () => void): void => {
  g.save();
  trace(g);
  g.clip();
  draw();
  g.restore();
};

const FONT = `Impact, "Arial Black", "Helvetica Neue", Inter, Arial, sans-serif`;

export interface Lettering {
  size: number;
  /** The text shrinks to stay inside this width. */
  room: number;
  color?: string;
  edge?: string;
  scale?: number;
}

/** Fat outlined lettering with a drop, readable on any background. */
export const lettering = (
  g: CanvasRenderingContext2D,
  text: string,
  [x, y]: Point,
  { size, room, color = "#ffffff", edge = INK, scale = 1 }: Lettering,
): void => {
  if (scale <= 0.01) return;
  g.save();
  g.translate(x, y);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${size}px ${FONT}`;
  const fit = clamp(room / Math.max(1, g.measureText(text).width + size * 0.3)) * scale;
  g.scale(fit, fit);
  g.lineJoin = "round";
  g.strokeStyle = edge;
  g.fillStyle = edge;
  g.lineWidth = size * 0.24;
  g.strokeText(text, 0, size * 0.07);
  g.strokeText(text, 0, 0);
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
};
