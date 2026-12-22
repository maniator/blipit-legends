type Point = readonly [x: number, y: number];

const NUMBERS_PER_COMMAND: Readonly<Record<string, number>> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  A: 7,
};

const CURVE_SAMPLES = 8;

interface Curve {
  from: Point;
  control1: Point;
  control2: Point;
  to: Point;
}

const sampleCurve = ({ from, control1, control2, to }: Curve): Point[] => {
  const at = (axis: 0 | 1, t: number): number => {
    const rest = 1 - t;
    return (
      rest ** 3 * from[axis] +
      3 * rest * rest * t * control1[axis] +
      3 * rest * t * t * control2[axis] +
      t ** 3 * to[axis]
    );
  };
  const points: Point[] = [];
  for (let step = 1; step < CURVE_SAMPLES; step += 1) {
    const t = step / CURVE_SAMPLES;
    points.push([at(0, t), at(1, t)]);
  }
  return [...points, to];
};

/** Half circles get their far side added; shorter arcs hardly bulge past their ends. */
const arcPoints = (from: Point, to: Point, radius: Point, large: boolean): Point[] => {
  const middleX = (from[0] + to[0]) / 2;
  const middleY = (from[1] + to[1]) / 2;
  if (Math.hypot(to[0] - from[0], to[1] - from[1]) > radius[0] * 1.6) {
    return [[middleX, middleY - radius[1]], [middleX, middleY + radius[1]], to];
  }
  return large ? [[middleX, middleY - 2 * radius[1]], to] : [to];
};

/** Points along an SVG path, close enough together to measure its size. */
export const pathPoints = (path: string): Point[] => {
  const tokens = path.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)/g) ?? [];
  const points: Point[] = [];
  let command = "M";
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  let lastControl: Point = [0, 0];
  let index = 0;

  while (index < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[index])) {
      command = tokens[index];
      index += 1;
    }
    const kind = command.toUpperCase();
    if (kind === "Z") {
      current = start;
      continue;
    }
    const count = NUMBERS_PER_COMMAND[kind];
    const values = tokens.slice(index, index + count).map(Number);
    index += count;
    const [originX, originY] = command === kind ? [0, 0] : current;
    const pointAt = (offset: number): Point => [
      originX + values[offset],
      originY + values[offset + 1],
    ];

    if (kind === "C" || kind === "S" || kind === "Q") {
      const mirrored: Point = [2 * current[0] - lastControl[0], 2 * current[1] - lastControl[1]];
      const control1 = kind === "S" ? mirrored : pointAt(0);
      const control2 = kind === "C" ? pointAt(2) : pointAt(0);
      const to = pointAt(count - 2);
      points.push(...sampleCurve({ from: current, control1, control2, to }));
      lastControl = control2;
      current = to;
      continue;
    }

    if (kind === "A") {
      const to = pointAt(5);
      points.push(...arcPoints(current, to, [values[0], values[1]], values[3] === 1));
      current = to;
    } else if (kind === "H") {
      current = [originX + values[0], current[1]];
      points.push(current);
    } else if (kind === "V") {
      current = [current[0], originY + values[0]];
      points.push(current);
    } else {
      current = pointAt(0);
      points.push(current);
      if (kind === "M") {
        start = current;
        // More numbers after a move are straight lines.
        command = command === "M" ? "L" : "l";
      }
    }
    lastControl = current;
  }
  return points;
};
