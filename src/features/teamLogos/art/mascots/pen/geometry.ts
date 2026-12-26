export interface Point {
  x: number;
  y: number;
}

export interface Curve {
  type: "curve";
  control1: Point;
  control2: Point;
  to: Point;
}

export type Segment = { type: "move"; to: Point } | Curve | { type: "close" };
export type Path = readonly Segment[];

interface Anchor extends Point {
  corner: boolean;
}

interface Spline {
  start: Point;
  curves: Curve[];
}

const point = (x: number, y: number): Point => ({ x, y });

const curve = (control1: Point, control2: Point, to: Point): Curve => ({
  type: "curve",
  control1,
  control2,
  to,
});

const distance = (from: Point, to: Point): number =>
  Math.hypot(to.x - from.x, to.y - from.y) || 1e-6;

const between = (from: Point, to: Point, share: number): Point =>
  point(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share);

/** Reads "x,y x,y! ...", where "!" marks a sharp corner and the other points are smooth. */
const parseAnchors = (points: string): Anchor[] =>
  points
    .trim()
    .split(/\s+/)
    .map((text) => {
      const corner = text.endsWith("!");
      const [x, y] = (corner ? text.slice(0, -1) : text).split(",").map(Number);
      return { x, y, corner };
    });

/** The direction of the line at a smooth point; nearer neighbors pull harder. */
const tangentAt = (before: Point, here: Point, after: Point): Point => {
  const toBefore = distance(before, here);
  const toAfter = distance(here, after);
  const x = ((here.x - before.x) / toBefore) * toAfter + ((after.x - here.x) / toAfter) * toBefore;
  const y = ((here.y - before.y) / toBefore) * toAfter + ((after.y - here.y) / toAfter) * toBefore;
  const length = Math.hypot(x, y) || 1;
  return point(x / length, y / length);
};

const splineThrough = (anchors: readonly Anchor[], closed: boolean): Spline => {
  const count = anchors.length;
  const tangents = anchors.map((anchor, i) => {
    const isEnd = !closed && (i === 0 || i === count - 1);
    if (anchor.corner || isEnd) return null;
    return tangentAt(anchors[(i + count - 1) % count], anchor, anchors[(i + 1) % count]);
  });
  const curves = anchors.slice(0, closed ? count : count - 1).map((from, i) => {
    const to = anchors[(i + 1) % count];
    const leaving = tangents[i];
    const arriving = tangents[(i + 1) % count];
    const reach = distance(from, to) * 0.37;
    const smooth1 = leaving && point(from.x + leaving.x * reach, from.y + leaving.y * reach);
    const smooth2 = arriving && point(to.x - arriving.x * reach, to.y - arriving.y * reach);
    const control1 = smooth1 ?? between(from, smooth2 ?? to, smooth2 ? 0.4 : 1 / 3);
    const control2 = smooth2 ?? between(to, control1, 0.4);
    return curve(control1, control2, to);
  });
  return { start: anchors[0], curves };
};

const toPath = ({ start, curves }: Spline, closed: boolean): Path => {
  const open: Segment[] = [{ type: "move", to: start }, ...curves];
  return closed ? [...open, { type: "close" }] : open;
};

/** A closed shape through the points. */
export const shape = (points: string): Path =>
  toPath(splineThrough(parseAnchors(points), true), true);

/** An open line through the points. */
export const openLine = (points: string): Path =>
  toPath(splineThrough(parseAnchors(points), false), false);

/** A closed shape from its right half, top to bottom, mirrored on the line x = `center`. */
export const mirrored = (rightHalf: string, center = 50): Path => {
  const right = parseAnchors(rightHalf);
  const left = right
    .filter(({ x }) => Math.abs(x - center) > 0.01)
    .reverse()
    .map((anchor) => ({ ...anchor, x: 2 * center - anchor.x }));
  return toPath(splineThrough([...right, ...left], true), true);
};

export const oval = (x: number, y: number, radiusX: number, radiusY = radiusX): Path => {
  const kappa = 0.5523;
  const bendX = radiusX * kappa;
  const bendY = radiusY * kappa;
  const top = point(x, y - radiusY);
  const right = point(x + radiusX, y);
  const bottom = point(x, y + radiusY);
  const left = point(x - radiusX, y);
  return [
    { type: "move", to: top },
    curve(point(x + bendX, top.y), point(right.x, y - bendY), right),
    curve(point(right.x, y + bendY), point(x + bendX, bottom.y), bottom),
    curve(point(x - bendX, bottom.y), point(left.x, y + bendY), left),
    curve(point(left.x, y - bendY), point(x - bendX, top.y), top),
    { type: "close" },
  ];
};

interface RoundedBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  radius: number;
}

export const roundedBox = ({ left, top, right, bottom, radius }: RoundedBox): Path => {
  const bend = radius * 0.45;
  const side = (end: Point): Curve => curve(end, end, end);
  return [
    { type: "move", to: point(left + radius, top) },
    side(point(right - radius, top)),
    curve(point(right - bend, top), point(right, top + bend), point(right, top + radius)),
    side(point(right, bottom - radius)),
    curve(point(right, bottom - bend), point(right - bend, bottom), point(right - radius, bottom)),
    side(point(left + radius, bottom)),
    curve(point(left + bend, bottom), point(left, bottom - bend), point(left, bottom - radius)),
    side(point(left, top + radius)),
    curve(point(left, top + bend), point(left + bend, top), point(left + radius, top)),
    { type: "close" },
  ];
};

const pointOnCurve = (from: Point, { control1, control2, to }: Curve, t: number): Point => {
  const rest = 1 - t;
  const weigh = (a: number, b: number, c: number, d: number): number =>
    rest * rest * rest * a + 3 * rest * rest * t * b + 3 * rest * t * t * c + t * t * t * d;
  return point(
    weigh(from.x, control1.x, control2.x, to.x),
    weigh(from.y, control1.y, control2.y, to.y),
  );
};

const pointOnSpline = ({ start, curves }: Spline, share: number): Point => {
  const position = Math.min(curves.length - 1e-9, Math.max(0, share * curves.length));
  const index = Math.floor(position);
  const from = index === 0 ? start : curves[index - 1].to;
  return pointOnCurve(from, curves[index], position - index);
};

/** The outline of a pen line that is thick in the middle and thin at both ends. */
export const taperedLine = (points: string, width: number): Path => {
  const spline = splineThrough(parseAnchors(points), false);
  const steps = 8;
  const upper: Anchor[] = [];
  const lower: Anchor[] = [];
  for (let step = 0; step <= steps; step++) {
    const share = step / steps;
    const here = pointOnSpline(spline, share);
    const ahead = pointOnSpline(spline, Math.min(1, share + 0.01));
    const behind = pointOnSpline(spline, Math.max(0, share - 0.01));
    const length = Math.hypot(ahead.x - behind.x, ahead.y - behind.y) || 1;
    const half = (width / 2) * (0.12 + 0.88 * Math.pow(Math.sin(Math.PI * share), 0.7));
    const offsetX = (-(ahead.y - behind.y) / length) * half;
    const offsetY = ((ahead.x - behind.x) / length) * half;
    const corner = step === 0 || step === steps;
    upper.push({ x: here.x + offsetX, y: here.y + offsetY, corner });
    lower.push({ x: here.x - offsetX, y: here.y - offsetY, corner });
  }
  return toPath(splineThrough([...upper, ...lower.reverse()], true), true);
};

/** Turns the M, L, Q and Z commands of a letter outline into a path. */
export const fromOutline = (outline: string): Path => {
  const path: Segment[] = [];
  let from = point(0, 0);
  for (const [, command, values] of outline.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const numbers = (values.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const to = point(numbers[numbers.length - 2], numbers[numbers.length - 1]);
    if (command === "Z") {
      path.push({ type: "close" });
      continue;
    }
    if (command === "M") path.push({ type: "move", to });
    if (command === "L") path.push(curve(between(from, to, 1 / 3), between(from, to, 2 / 3), to));
    if (command === "Q") {
      const control = point(numbers[0], numbers[1]);
      path.push(curve(between(from, control, 2 / 3), between(to, control, 2 / 3), to));
    }
    from = to;
  }
  return path;
};

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A box of negative size, so that joining it with any other box gives the other box. */
export const NO_BOUNDS: Bounds = { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };

export const joinBounds = (a: Bounds, b: Bounds): Bounds => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
});

export const boundsOf = (path: Path): Bounds => {
  let bounds = NO_BOUNDS;
  let from = point(0, 0);
  const include = ({ x, y }: Point): void => {
    bounds = joinBounds(bounds, { left: x, top: y, right: x, bottom: y });
  };
  for (const segment of path) {
    if (segment.type === "close") continue;
    if (segment.type === "move") include(segment.to);
    if (segment.type === "curve") {
      const spline = { start: from, curves: [segment] };
      for (let step = 1; step <= 8; step++) include(pointOnSpline(spline, step / 8));
    }
    from = segment.to;
  }
  return bounds;
};
