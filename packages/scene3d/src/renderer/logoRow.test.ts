import { describe, expect, it } from "vitest";

import { bleedEdges } from "./logoRow";

describe("bleedEdges", () => {
  it("gives see-through pixels the color of the edge of their own drawing", () => {
    const edge = [200, 100, 50, 128];
    const other = [10, 20, 30, 128];
    const solid = [9, 9, 9, 255];
    const hole = [0, 0, 0, 0];
    // Three drawings of two pixels.
    const data = new Uint8ClampedArray([edge, hole, solid, hole, hole, other].flat());
    bleedEdges({ data, width: 6, height: 1 } as ImageData, 3);
    const filled = [edge, [200, 100, 50, 0], solid, hole, [10, 20, 30, 0], other];
    expect([...data]).toEqual(filled.flat());
  });
});
