import type { Part, Point } from "../paint";
import { bend, fill, oval, stroke } from "../paint";
import { INK } from "../paint";

/** How an animal is caught at one moment. Its nose is at x = 0 and the ground at y = 0. */
export interface Pose {
  /** Strides taken, with fractions. */
  phase: number;
  /** 0 standing, 1 flat out. */
  effort: number;
  happy?: boolean;
}

const TURN = Math.PI * 2;

export const swing = (phase: number, offset = 0): number => Math.sin((phase + offset) * TURN);

interface Leg {
  hip: Point;
  offset: number;
  color: string;
  thick: number;
  reach: number;
  lift: number;
  foot: { color: string; rx: number; ry: number };
}

/** A leg that pushes back along the ground and lifts on its way forward. */
export const leg = ({ phase, effort }: Pose, l: Leg): Part[] => {
  const angle = (phase + l.offset) * TURN;
  const lift = Math.max(0, -Math.sin(angle)) * l.lift * effort;
  const foot: Point = [l.hip[0] + Math.cos(angle) * l.reach * effort, -l.foot.ry - lift];
  const knee: Point = [(l.hip[0] + foot[0]) / 2 + 8, (l.hip[1] + foot[1]) / 2 - lift * 0.2];
  const tip = lift * -0.025;
  return [
    { trace: bend(l.hip, knee, foot), color: l.color, line: l.thick },
    { trace: oval(foot[0] + 4, foot[1], l.foot.rx, l.foot.ry, -tip), color: l.foot.color },
  ];
};

/** A big cartoon eye; a happy one is squeezed shut in a smile. */
export const eye = (
  g: CanvasRenderingContext2D,
  [x, y]: Point,
  size: number,
  { happy }: Pose,
): void => {
  if (happy) {
    stroke(g, INK, 5, bend([x - size, y + 3], [x, y - size * 1.5], [x + size, y + 3]));
    return;
  }
  fill(g, INK, oval(x, y, size + 3.5, size * 1.15 + 3.5));
  fill(g, "#ffffff", oval(x, y, size, size * 1.15));
  fill(g, INK, oval(x + size * 0.32, y + 1, size * 0.52, size * 0.68));
  fill(g, "#ffffff", oval(x + size * 0.48, y - size * 0.3, size * 0.2));
};
