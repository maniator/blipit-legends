import { mirrored, openLine, oval, type Path, roundedBox, shape, taperedLine } from "./geometry";
import { IDENTITY, type Matrix, multiply, scaleOf, transformPath, translation } from "./matrix";
import type { Palette } from "./palette";

export { mirrored, oval, roundedBox, shape };

/** A path, or the points of a closed shape. */
type Area = Path | string;

export interface Clip {
  id: string;
  path: Path;
  outer: Clip | null;
}

export interface Mark {
  path: Path;
  fill: string;
  /** Above 0, the path is a line of this width and not a filled area. */
  width: number;
  /** Width of the ink line around the mark, in normal ink lines. 0 is no line. */
  ink: number;
  /** Whether the mark is part of the outer shape that gets the thick outline. */
  silhouette: boolean;
  clip: Clip | null;
}

interface MarkStyle {
  fill: string;
  width?: number;
  ink?: number;
  silhouette?: boolean;
}

interface Placement {
  x?: number;
  y?: number;
  /** Degrees, clockwise. */
  turn?: number;
  scale?: number;
  /** Stretches sideways; -1 flips left and right. */
  stretch?: number;
  /** The point that stays in place while turning and scaling. */
  pivotX?: number;
  pivotY?: number;
}

export interface Tube {
  points: string;
  width: number;
}

const toArea = (area: Area): Path => (typeof area === "string" ? shape(area) : area);

let clipCount = 0;

/**
 * Collects the marks of one drawing. Silhouette marks (outline, tube, merge) also make up the thick
 * outer line; the others only show on top of them. The drawing may use any size and place, since it
 * is fitted into the logo at the end.
 */
export class Pen {
  readonly marks: Mark[] = [];
  private matrix: Matrix = IDENTITY;
  private clip: Clip | null = null;

  /** `small` leaves out the details that would be lost at 24px. */
  constructor(
    readonly colors: Palette,
    readonly small: boolean,
  ) {}

  private add(path: Path, { fill, width = 0, ink = 0, silhouette = false }: MarkStyle): void {
    this.marks.push({
      path: transformPath(path, this.matrix),
      fill,
      width: width * scaleOf(this.matrix),
      ink,
      silhouette,
      clip: this.clip,
    });
  }

  /** A part of the silhouette with an ink line around it. */
  outline(area: Area, fill: string, ink = 1): void {
    this.add(toArea(area), { fill, ink, silhouette: true });
  }

  /** A flat color without a line. */
  fill(area: Area, fill: string): void {
    this.add(toArea(area), { fill });
  }

  /** A flat color with an ink line around it. */
  inked(area: Area, fill: string, ink = 1): void {
    this.add(toArea(area), { fill, ink });
  }

  /** A thick line that is part of the silhouette, for arms, tails and handles. */
  tube(points: string, width: number, fill: string, ink = 1): void {
    this.add(openLine(points), { fill, width, ink, silhouette: true });
  }

  /** A line of even width. */
  line(points: string, width: number, fill = this.colors.ink): void {
    this.add(openLine(points), { fill, width });
  }

  /** A line that swells in the middle, for brows, creases and hair. */
  brush(points: string, width: number, fill = this.colors.ink): void {
    this.fill(taperedLine(points, width), fill);
  }

  /** Several parts melted into one, with an ink line only around the whole. */
  merge(parts: readonly (Path | Tube)[], fill: string): void {
    for (const part of parts) {
      if ("points" in part) this.tube(part.points, part.width, fill);
      else this.outline(part, fill);
    }
    for (const part of parts) {
      if ("points" in part) this.line(part.points, part.width, fill);
      else this.fill(part, fill);
    }
  }

  /** Shows what `draw` draws only inside the area. */
  inside(area: Area, draw: () => void): void {
    const outer = this.clip;
    clipCount += 1;
    this.clip = {
      id: `mascot-clip-${clipCount}`,
      path: transformPath(toArea(area), this.matrix),
      outer,
    };
    draw();
    this.clip = outer;
  }

  /** Moves, turns and scales what `draw` draws. */
  place(placement: Placement, draw: () => void): void {
    const { x = 0, y = 0, turn = 0, scale = 1, stretch = 1, pivotX = 0, pivotY = 0 } = placement;
    const angle = (turn * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const scaleX = stretch * scale;
    const turnAndScale: Matrix = [cos * scaleX, sin * scaleX, -sin * scale, cos * scale, 0, 0];
    const aroundPivot = multiply(turnAndScale, translation(-pivotX, -pivotY));
    this.within(multiply(translation(x + pivotX, y + pivotY), aroundPivot), draw);
  }

  /** Draws the right side, then the same again mirrored on the line x = `center`. */
  bothSides(draw: () => void, center = 50): void {
    draw();
    this.within([-1, 0, 0, 1, 2 * center, 0], draw);
  }

  private within(matrix: Matrix, draw: () => void): void {
    const before = this.matrix;
    this.matrix = multiply(before, matrix);
    draw();
    this.matrix = before;
  }
}
