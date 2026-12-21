import type { TeamLook } from "@feat/broadcast/renderer/types";
import { theme } from "@shared/theme";

const channel = (hex: string, at: number): number => {
  const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const luminance = (color: string): number => {
  const hex = color.replace("#", "");
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  if (!/^[0-9a-f]{6}/i.test(full)) return 0;
  return 0.2126 * channel(full, 0) + 0.7152 * channel(full, 2) + 0.0722 * channel(full, 4);
};

/** Black or white, whichever reads better. One of them always reaches 4.5:1. */
export const inkOn = (background: string): string => {
  const level = luminance(background);
  const onWhite = 1.05 / (level + 0.05);
  const onBlack = (level + 0.05) / 0.05;
  return onWhite >= onBlack ? theme.colors.textPrimary : theme.colors.bgVoid;
};

export type TeamPair = readonly [away: TeamLook, home: TeamLook];
