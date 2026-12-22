/** OKLab: lightness from 0 to 1, then green to red and blue to yellow. */
export type Lab = readonly [number, number, number];

const toLinear = (channel: number): number =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

const fromLinear = (channel: number): number =>
  channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;

export const toLab = (hex: string): Lab => {
  const [red, green, blue] = [1, 3, 5].map((start) =>
    toLinear(parseInt(hex.slice(start, start + 2), 16) / 255),
  );
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

const labToLinear = ([lightness, a, b]: Lab): number[] => {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};

const toHexPair = (channel: number): string => {
  const inRange = Math.min(1, Math.max(0, channel));
  return Math.round(fromLinear(inRange) * 255)
    .toString(16)
    .padStart(2, "0");
};

/** Washes the color out step by step until a screen can show it at this lightness. */
export const toHex = ([lightness, a, b]: Lab): string => {
  let strength = 1;
  let channels = labToLinear([lightness, a, b]);
  while (strength > 0.01 && channels.some((value) => value <= -0.002 || value >= 1.002)) {
    strength -= 0.05;
    channels = labToLinear([lightness, a * strength, b * strength]);
  }
  return `#${channels.map(toHexPair).join("")}`;
};

export const lightnessOf = (hex: string): number => toLab(hex)[0];

export const colorDistance = (first: string, second: string): number => {
  const a = toLab(first);
  const b = toLab(second);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/** The same hue at another lightness; `strength` makes it duller (below 1) or stronger. */
export const withLightness = (hex: string, lightness: number, strength = 1): string => {
  const [, a, b] = toLab(hex);
  return toHex([lightness, a * strength, b * strength]);
};
