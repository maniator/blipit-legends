type Rgb = readonly [number, number, number];

const rgbOf = (hex: string): Rgb => {
  const digits = hex.replace("#", "");
  const full = digits.length === 3 ? digits.replace(/./g, "$&$&") : digits;
  const value = /^[0-9a-f]{6}/i.test(full) ? parseInt(full.slice(0, 6), 16) : 0x24406e;
  return [value >> 16, (value >> 8) & 255, value & 255];
};

export const mix = (from: string, to: string, amount: number): string => {
  const a = rgbOf(from);
  const b = rgbOf(to);
  const part = (i: 0 | 1 | 2): number => Math.round(a[i] + (b[i] - a[i]) * amount);
  return `rgb(${part(0)}, ${part(1)}, ${part(2)})`;
};

/** How bright a color looks, 0 to 1. */
export const brightness = (hex: string): number => {
  const [r, g, b] = rgbOf(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};
