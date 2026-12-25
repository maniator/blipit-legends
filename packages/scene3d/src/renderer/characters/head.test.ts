import { describe, expect, it } from "vitest";

import { isOnHead, settleHead } from "./head";

const move = (...at: number[]) => Array.from(settleHead(new Float32Array(at)));

describe("settleHead", () => {
  it("brings the crown and chin down towards the collar", () => {
    const [, crown] = move(0, 1.84, 0.03);
    const [, chin] = move(0, 1.62, 0.1);
    expect(crown).toBeLessThan(1.84);
    expect(chin).toBeLessThan(1.605);
    expect(crown - chin).toBeGreaterThan(1.84 - 1.62);
  });

  it("leaves the chest where the jersey expects it", () => {
    expect(move(0.05, 1.49, 0.08)).toEqual(Array.from(new Float32Array([0.05, 1.49, 0.08])));
  });

  it("moves a hat exactly as it moves the head under it", () => {
    expect(["head", "cap", "helmet", "catcher_helmet", "mask"].every(isOnHead)).toBe(true);
    expect(isOnHead("jersey")).toBe(false);
  });

  it("keeps the neck in order, with nothing folded over", () => {
    const heights = Array.from({ length: 40 }, (_, i) => move(0, 1.48 + i * 0.005, 0.03)[1]);
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1]);
  });
});
