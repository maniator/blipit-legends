import { luminance } from "@blipit/league";

type Triple = readonly [number, number, number];

const channels = (hex: string): Triple => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** `from` moved toward `to`: 0 keeps `from`, 1 gives `to`. */
export const mix = (from: string, to: string, amount: number): string => {
  const target = channels(to);
  const mixed = channels(from).map((value, index) =>
    Math.round(value + (target[index] - value) * amount)
      .toString(16)
      .padStart(2, "0"),
  );
  return `#${mixed.join("")}`;
};

export const shade = (color: string, amount: number): string => mix(color, "#0b0912", amount);

export const tint = (color: string, amount: number): string => mix(color, "#ffffff", amount);

/** WCAG contrast, from 1 (the same) to 21 (black on white). */
export const contrast = (a: string, b: string): number => {
  const lightA = luminance(a);
  const lightB = luminance(b);
  return (Math.max(lightA, lightB) + 0.05) / (Math.min(lightA, lightB) + 0.05);
};

const okLab = (hex: string): Triple => {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [
    0.2105 * l + 0.7936 * m - 0.0041 * s,
    1.978 * l - 2.4286 * m + 0.4506 * s,
    0.0259 * l + 0.7828 * m - 0.8087 * s,
  ];
};

/** OKLab distance that counts hue more than lightness, since `contrast` already covers lightness. */
export const hueDistance = (a: string, b: string): number => {
  const from = okLab(a);
  const to = okLab(b);
  return Math.hypot((from[0] - to[0]) * 0.6, (from[1] - to[1]) * 2, (from[2] - to[2]) * 2);
};
