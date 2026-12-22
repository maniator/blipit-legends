/**
 * The few math functions the engine needs, built from operations every browser must round the
 * same way (+, -, *, / and Math.sqrt). The built-in versions may differ in the last digit, and
 * a last digit can turn a catch into a hit.
 */
export const PI = 3.141592653589793;
const HALF_PI = PI / 2;
const LN2 = 0.6931471805599453;

/** Series for an angle up to an eighth of a turn either way. */
const sinSmall = (r: number): number => {
  let sum = 1;
  for (let n = 16; n >= 2; n -= 2) sum = 1 - ((r * r) / (n * (n + 1))) * sum;
  return r * sum;
};
const cosSmall = (r: number): number => {
  let sum = 1;
  for (let n = 17; n >= 1; n -= 2) sum = 1 - ((r * r) / (n * (n + 1))) * sum;
  return sum;
};

export const sin = (x: number): number => {
  const quarter = Math.round(x / HALF_PI);
  const r = x - quarter * HALF_PI;
  const turn = ((quarter % 4) + 4) % 4;
  if (turn === 0) return sinSmall(r);
  if (turn === 1) return cosSmall(r);
  return turn === 2 ? -sinSmall(r) : -cosSmall(r);
};
export const cos = (x: number): number => sin(x + HALF_PI);

const atan = (x: number): number => {
  // Halving the angle twice leaves a number small enough for a short series.
  const a = x / (1 + Math.sqrt(1 + x * x));
  const b = a / (1 + Math.sqrt(1 + a * a));
  const s = b * b;
  let sum = 0;
  for (let k = 21; k >= 1; k -= 2) sum = 1 / k - s * sum;
  return 4 * b * sum;
};
export const atan2 = (y: number, x: number): number => {
  if (x === 0 && y === 0) return 0;
  if (Math.abs(y) > Math.abs(x)) return (y > 0 ? HALF_PI : -HALF_PI) - atan(x / y);
  const a = atan(y / x);
  if (x > 0) return a;
  return y >= 0 ? a + PI : a - PI;
};

export const exp = (x: number): number => {
  if (x > 700) return Infinity;
  if (x < -700) return 0;
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  let sum = 1;
  for (let n = 14; n >= 1; n--) sum = 1 + (r / n) * sum;
  for (let i = 0; i < k; i++) sum *= 2;
  for (let i = 0; i > k; i--) sum /= 2;
  return sum;
};
/** Natural logarithm of a positive number. */
export const log = (x: number): number => {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN;
  if (x === Infinity) return Infinity;
  let m = x;
  let k = 0;
  while (m > 1.5) {
    m /= 2;
    k++;
  }
  while (m < 0.75) {
    m *= 2;
    k--;
  }
  const s = (m - 1) / (m + 1);
  const q = s * s;
  let sum = 0;
  for (let n = 21; n >= 1; n -= 2) sum = 1 / n + q * sum;
  return 2 * s * sum + k * LN2;
};

export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y);
export const clamp = (x: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, x));
export const radians = (degrees: number): number => (degrees * PI) / 180;

/** Kept to this many decimals, so a save isn't full of digits nobody can see. Never -0. */
export const keep = (x: number, decimals: number): number => {
  const by = [1, 10, 100, 1000, 10000][decimals]!;
  return Math.round(x * by) / by + 0;
};
