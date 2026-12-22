/** One picture of a show. Every pixel follows from these fields, so pause and seek just work. */
export interface ShowFrame {
  width: number;
  height: number;
  /** Seconds since the show began. */
  time: number;
  /** How long the show has, 4 to 60 seconds. It holds its last picture afterwards. */
  duration: number;
  seed: string;
  park: string;
  home: string;
  /** The home team's primary and secondary colors, as hex. */
  colors: readonly [string, string];
}

export type ShowKind = "derby" | "caps";

/**
 * The canvas a show draws on: always 432 units tall or taller, scaled to fill the real one, so
 * art and text are laid out once for every screen shape.
 */
export interface Stage {
  g: CanvasRenderingContext2D;
  wide: number;
  high: number;
  frame: ShowFrame;
}
