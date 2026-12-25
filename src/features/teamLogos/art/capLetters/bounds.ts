import type { Art, Shape, Spot } from "./art";
import { isList } from "./art";
import { pathPoints } from "./pathPoints";
import { EDGE_WIDTH } from "./render";

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** An SVG matrix: x' = a*x + c*y + e and y' = b*x + d*y + f. */
interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

const multiply = (outer: Matrix, inner: Matrix): Matrix => ({
  a: outer.a * inner.a + outer.c * inner.b,
  b: outer.b * inner.a + outer.d * inner.b,
  c: outer.a * inner.c + outer.c * inner.d,
  d: outer.b * inner.c + outer.d * inner.d,
  e: outer.a * inner.e + outer.c * inner.f + outer.e,
  f: outer.b * inner.e + outer.d * inner.f + outer.f,
});

const spotMatrix = ({ x, y, scale = 1, turn = 0, mirrored = false }: Spot): Matrix => {
  const angle = (turn * Math.PI) / 180;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const side = mirrored ? -1 : 1;
  return { a: cos * side, b: sin * side, c: -sin, d: cos, e: x, f: y };
};

interface Growth {
  points: readonly (readonly [number, number])[];
  matrix: Matrix;
  margin: number;
}

const grow = (bounds: Bounds, { points, matrix, margin }: Growth): void => {
  const { a, b, c, d, e, f } = matrix;
  for (const [x, y] of points) {
    const pageX = a * x + c * y + e;
    const pageY = b * x + d * y + f;
    bounds.left = Math.min(bounds.left, pageX - margin);
    bounds.top = Math.min(bounds.top, pageY - margin);
    bounds.right = Math.max(bounds.right, pageX + margin);
    bounds.bottom = Math.max(bounds.bottom, pageY + margin);
  }
};

const visit = (shape: Shape, matrix: Matrix, extra: number, bounds: Bounds): void => {
  switch (shape.kind) {
    case "inside":
      if (shape.sizes) measure(shape.art, matrix, extra, bounds);
      return;
    case "bitten":
      measure(shape.art, matrix, extra, bounds);
      return;
    case "reach":
      grow(bounds, { points: [[shape.x, shape.y]], matrix, margin: 0 });
      return;
    case "placed":
      measure(shape.art, multiply(matrix, spotMatrix(shape.spot)), extra, bounds);
      return;
    case "stretched": {
      const { x, y, scaleX, scaleY } = shape.stretch;
      const inner = multiply(matrix, { a: scaleX, b: 0, c: 0, d: scaleY, e: x, f: y });
      // A letter stretched one way also gets a thicker outline that way.
      const lopsided = Math.max(scaleX, scaleY) / Math.sqrt(scaleX * scaleY) - 1;
      measure(shape.art, inner, extra + lopsided * 6, bounds);
      return;
    }
    case "area": {
      const margin = shape.outlined ? extra + (shape.edge ? EDGE_WIDTH : 0) : 0;
      grow(bounds, { points: pathPoints(shape.path), matrix, margin });
      return;
    }
    case "line": {
      const scale = Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c));
      const margin = (shape.width / 2) * scale + (shape.outlined ? extra : 0);
      grow(bounds, { points: pathPoints(shape.path), matrix, margin });
    }
  }
};

const measure = (art: Art, matrix: Matrix, extra: number, bounds: Bounds): void => {
  if (isList(art)) art.forEach((part) => measure(part, matrix, extra, bounds));
  else visit(art, matrix, extra, bounds);
};

/** A close box around the art without its outline, so every logo fills its square. */
export const boundsOf = (art: Art): Bounds => {
  const bounds: Bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  measure(art, IDENTITY, 0, bounds);
  return bounds;
};
