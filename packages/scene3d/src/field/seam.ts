import type { Vec3 } from "./geometry";

/**
 * The one long seam of a baseball, on a ball of radius 1. It winds round twice, up and down between
 * the two poles, and leaves two covers of the same figure-eight shape.
 */

/** Stitches on each side of the seam of an official ball. */
export const STITCHES = 108;
/** Radians from a pole to the seam on either side: the necks of the two covers. */
const NECK = 0.38;
/** How far the seam swings aside on its way from one neck to the other. */
const SWING = 0.52;
const TURNS = 4 * Math.PI;

/** A point of the seam; `along` goes from 0 to 1 once round all of it. */
export const seamPoint = (along: number): Vec3 => {
  const k = along * TURNS;
  const height = (Math.PI / 2 - NECK) * Math.cos(k);
  const round = k / 2 + SWING * Math.sin(2 * k);
  return [Math.cos(height) * Math.cos(round), Math.cos(height) * Math.sin(round), Math.sin(height)];
};

/** Which way the seam runs at a point of it; length 1. */
export const seamDirection = (along: number): Vec3 => {
  const [a, b] = [seamPoint(along - 1e-4), seamPoint(along + 1e-4)];
  const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(...way);
  return [way[0] / long, way[1] / long, way[2] / long];
};
