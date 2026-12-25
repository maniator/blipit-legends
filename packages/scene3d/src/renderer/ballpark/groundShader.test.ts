import { Raycaster, Texture, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";

import { MOUND_HEIGHT, RUBBER_DISTANCE } from "../../field/geometry";
import { designFor } from "./design";
import { createGround } from "./ground";
import { groundHeight, MOUND_CENTRE_Z, MOUND_RADIUS } from "./groundShader";

const home = { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" };

// Thousands of seats and people take a while on a busy build machine.
vi.setConfig({ testTimeout: 300_000 });

describe("groundHeight", () => {
  it("is level everywhere but the mound", () => {
    expect(groundHeight(0, 0)).toBe(0);
    expect(groundHeight(20, -20)).toBe(0);
    expect(groundHeight(0, MOUND_CENTRE_Z + MOUND_RADIUS + 0.01)).toBe(0);
  });

  it("is regulation height at the rubber and falls smoothly to the grass", () => {
    expect(groundHeight(0, -RUBBER_DISTANCE)).toBeCloseTo(MOUND_HEIGHT, 5);
    let last = MOUND_HEIGHT;
    for (let z = -RUBBER_DISTANCE; z < MOUND_CENTRE_Z + MOUND_RADIUS; z += 0.02) {
      const y = groundHeight(0, z);
      expect(y).toBeLessThanOrEqual(last + 1e-9);
      expect(last - y).toBeLessThan(0.01);
      last = y;
    }
    expect(last).toBeLessThan(0.01);
  });
});

describe("ground", () => {
  it("lays home plate and the rubber where they can be seen from above", () => {
    const { group, dispose } = createGround(
      new Texture(),
      { grass: new Texture(), clay: new Texture(), logos: new Texture() },
      designFor("x", home),
      false,
    );
    group.updateMatrixWorld(true);
    const hit = (x: number, z: number): number => {
      const down = new Raycaster(new Vector3(x, 5, z), new Vector3(0, -1, 0));
      return down.intersectObject(group.children[2]!).length;
    };
    expect(hit(0, -0.3)).toBeGreaterThan(0);
    expect(hit(0.05, -0.1)).toBeGreaterThan(0);
    expect(hit(0.2, -0.05)).toBe(0);
    // The front edge is the regulation distance from the back of the plate.
    expect(hit(0, -RUBBER_DISTANCE - 0.05)).toBeGreaterThan(0);
    expect(hit(0, -RUBBER_DISTANCE + 0.05)).toBe(0);
    dispose();
  });
});
