import type { Path, Point } from "./geometry";

/** The six numbers of an SVG `matrix(a b c d e f)`. */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export const translation = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];

export const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

/** How much the matrix enlarges a line's width. */
export const scaleOf = (matrix: Matrix): number =>
  Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]));

export const transformPath = (path: Path, matrix: Matrix): Path => {
  const move = ({ x, y }: Point): Point => ({
    x: matrix[0] * x + matrix[2] * y + matrix[4],
    y: matrix[1] * x + matrix[3] * y + matrix[5],
  });
  return path.map((segment) => {
    if (segment.type === "close") return segment;
    if (segment.type === "move") return { type: "move", to: move(segment.to) };
    return {
      type: "curve",
      control1: move(segment.control1),
      control2: move(segment.control2),
      to: move(segment.to),
    };
  });
};
