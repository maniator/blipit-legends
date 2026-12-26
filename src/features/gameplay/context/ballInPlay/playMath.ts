/**
 * Arithmetic for the ball-in-play model.
 *
 * The same seed must play the same game in every browser. `+ - * /` and
 * `Math.sqrt` are exactly specified, but `Math.sin`, `Math.exp` and friends may
 * differ in the last digit between engines, so this folder uses only what is here.
 */

const DEGREES_TO_RADIANS = 0.017453292519943295;

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export const roundTo = (value: number, digits: number): number => {
  const scale = digits === 2 ? 100 : digits === 1 ? 10 : 1;
  // `+ 0` turns a rounded -0 into 0, so a saved state compares equal once reloaded.
  return Math.round(value * scale) / scale + 0;
};

/** Sine of an angle in degrees (Taylor series on ±90°, accurate to about 1e-7). */
export const sinDeg = (degrees: number): number => {
  let wrapped = degrees % 360;
  if (wrapped > 180) wrapped -= 360;
  if (wrapped < -180) wrapped += 360;
  if (wrapped > 90) wrapped = 180 - wrapped;
  if (wrapped < -90) wrapped = -180 - wrapped;
  const x = wrapped * DEGREES_TO_RADIANS;
  const x2 = x * x;
  return (
    x *
    (1 -
      (x2 / 6) *
        (1 - (x2 / 20) * (1 - (x2 / 42) * (1 - (x2 / 72) * (1 - (x2 / 110) * (1 - x2 / 156))))))
  );
};

export const cosDeg = (degrees: number): number => sinDeg(degrees + 90);

export interface Point {
  /** Feet toward the first-base side. */
  x: number;
  /** Feet toward center field. */
  y: number;
}

export const distanceBetween = (a: Point, b: Point): number => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
};
