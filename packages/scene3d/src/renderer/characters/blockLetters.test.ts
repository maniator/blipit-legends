import { expect, it } from "vitest";

import { canDraw, drawBlock } from "./blockLetters";

const canvas = () => {
  const calls: Record<string, number[][]> = {};
  const g = new Proxy({} as Record<string, unknown>, {
    get: (own, name: string) =>
      own[name] ?? ((...args: number[]) => void (calls[name] ??= []).push(args)),
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls };
};

it("knows every letter and number a jersey needs, and leaves other alphabets to a font", () => {
  expect(canDraw("ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789")).toBe(true);
  expect(canDraw("O'Neil-Peña Jr.")).toBe(true);
  expect(canDraw("O’Neil Đorđević Æsir")).toBe(true);
  expect(canDraw("山田")).toBe(false);
});

it("squeezes long names into the space across the shoulders", () => {
  const middles = (text: string) => {
    const { g, calls } = canvas();
    const layers = [{ color: "#000", grow: 0 }];
    drawBlock(g, { text, x: 100, y: 50, height: 20, maxWidth: 120, layers });
    return calls.translate.map(([x]) => x).filter((x) => x > 20);
  };
  const long = middles("Featherstonehaugh");
  expect(Math.max(...long) - Math.min(...long)).toBeLessThan(120);
  const short = middles("Li");
  expect(Math.max(...short) - Math.min(...short)).toBeLessThan(40);
});

it("puts a lone letter in the middle of its place", () => {
  const { g, calls } = canvas();
  const layers = [{ color: "#000", grow: 0 }];
  drawBlock(g, { text: "I", x: 100, y: 50, height: 20, maxWidth: 120, layers });
  const [[place], [grid]] = calls.translate;
  expect(place).toBeCloseTo(100);
  expect(calls.moveTo[0][0] + grid, "the stroke").toBeCloseTo(0);
});
