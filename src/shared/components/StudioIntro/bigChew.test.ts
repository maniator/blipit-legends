import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LETTERS } from "./art";
import { BIG_CHEW_SECONDS, createBigChew } from "./bigChew";

/** The shapes only need to be told apart here. */
class FakePath {
  constructor(readonly d: string) {}
}

const makeContext = (width: number, height: number) => {
  const filled: unknown[] = [];
  const radii: number[] = [];
  const quiet = vi.fn();
  const context = {
    canvas: { width, height },
    fill: (path?: unknown) => filled.push(path),
    arc: (_x: number, _y: number, radius: number) => radii.push(radius),
    fillRect: vi.fn(),
    setTransform: vi.fn(),
    ...Object.fromEntries(
      "save restore translate rotate scale beginPath closePath moveTo lineTo stroke rect"
        .split(" ")
        .map((name) => [name, quiet]),
    ),
  };
  return { context, filled, radii };
};
const draws = (width: number, height: number, t: number) => {
  const made = makeContext(width, height);
  createBigChew(made.context as unknown as CanvasRenderingContext2D)(t);
  return made;
};
const lettersIn = (filled: unknown[]) =>
  filled.filter((path) => path instanceof FakePath && LETTERS.some(({ d }) => d === path.d));

describe("Big Chew", () => {
  beforeEach(() => vi.stubGlobal("Path2D", FakePath));
  afterEach(() => vi.unstubAllGlobals());

  it("shows the whole name at the end, and none of it before the pop", () => {
    expect(lettersIn(draws(1280, 720, 1.9).filled)).toHaveLength(0);
    expect(lettersIn(draws(1280, 720, BIG_CHEW_SECONDS).filled)).toHaveLength(LETTERS.length);
  });

  it("blows the bubble bigger on a tall screen, so that it still covers it", () => {
    const biggest = (width: number, height: number) =>
      Math.max(...draws(width, height, 1.94).radii);
    expect(biggest(412, 915)).toBeGreaterThan(biggest(1280, 720));
  });

  it.each([
    [1280, 720],
    [412, 915],
    [915, 412],
  ])("paints all of a %i by %i screen at every moment", (width, height) => {
    for (let t = 0; t <= BIG_CHEW_SECONDS; t += 0.05) {
      const { context } = draws(width, height, t);
      const [scale, , , , left, top] = context.setTransform.mock.lastCall as number[];
      const [x, y, w, h] = context.fillRect.mock.calls[0] as number[];
      expect(x! * scale! + left!).toBeCloseTo(0);
      expect(y! * scale! + top!).toBeCloseTo(0);
      expect(w! * scale!).toBeCloseTo(width);
      expect(h! * scale!).toBeCloseTo(height);
    }
  });

  it("draws nothing on a canvas without a size", () => {
    expect(draws(0, 0, 1).context.fillRect).not.toHaveBeenCalled();
  });
});
