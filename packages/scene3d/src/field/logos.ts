import type { GroundPoint } from "./geometry";

/**
 * The two logos painted on the grass in foul ground, one on each side of home plate and square, in
 * metres. Real parks put theirs in the same place: past the dirt around the plate, along the base
 * line, clear of the on-deck circle and of the chalk lane that runners take to first.
 */
export const FIELD_LOGO = {
  /** From the back point of the plate up the base line, to the middle of the logo. */
  along: 10.2,
  /** From the base line out into foul ground, to the middle of the logo. */
  outside: 5.2,
  size: 7.2,
} as const;

/**
 * A point of a logo, as shares of it from the middle: `right` and `up` as someone behind the plate
 * sees it. Both logos stand upright toward the infield, so each also reads from the seats next to it.
 */
export const fieldLogoPoint = (
  side: "first" | "third",
  { right, up }: { right: number; up: number },
): GroundPoint => {
  const sign = side === "first" ? 1 : -1;
  const along = FIELD_LOGO.along + sign * right * FIELD_LOGO.size;
  const outside = FIELD_LOGO.outside - up * FIELD_LOGO.size;
  return [sign * (along + outside) * Math.SQRT1_2, (outside - along) * Math.SQRT1_2];
};
