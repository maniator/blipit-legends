export interface Focus {
  /** Metres to whatever the shot is about. */
  metres: number;
  /** How far something infinitely distant spreads, as a share of the picture's height. */
  blur: number;
}

/** Past this a background turns to soup. */
const SOFTEST = 0.012;
/** Metres a box lens opens at most. */
const WIDEST = 0.1;
/** Metres of opening for a lens that takes in as much as it is far away, twice over. */
const OPENING = 0.002;

/**
 * What the lens does to the background. The longer a lens, the wider it opens, so close-ups fall
 * out of focus behind the player while a wide view of the field stays sharp to the wall.
 */
export const focusFor = (metres: number, fov: number): Focus => {
  const half = Math.tan((fov * Math.PI) / 360);
  const opening = Math.min(WIDEST, OPENING / half);
  const height = Math.max(0.1, 2 * metres * half);
  return { metres, blur: Math.min(SOFTEST, opening / 2 / height) };
};
