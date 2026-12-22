/** Vertical angles in degrees: from a whole infield to the longest lens a broadcast shot uses. */
const WIDEST = 75;
const LONGEST = 0.4;

/** Slider position, 0 (wide) to 100 (long), for a lens. Even steps look like even steps. */
export const zoomOf = (fov: number): number => {
  const k = Math.log(WIDEST / fov) / Math.log(WIDEST / LONGEST);
  return Math.round(Math.min(1, Math.max(0, k)) * 100);
};

export const lensOf = (zoom: number): number => WIDEST * (LONGEST / WIDEST) ** (zoom / 100);
