import {
  type Mesh,
  type MeshStandardMaterial,
  Raycaster,
  ShaderLib,
  Texture,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";

import { MOUND_HEIGHT, RUBBER_DISTANCE } from "../../field/geometry";
import { FIELD_LOGO, fieldLogoPoint } from "../../field/logos";
import { designFor } from "./design";
import { createGround } from "./ground";
import { GROUND_DECLARATIONS, groundHeight, MOUND_CENTRE_Z, MOUND_RADIUS } from "./groundShader";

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

describe("the logos painted on the grass", () => {
  /** Where on the row of two pictures the shader looks for a place, by running its own formulas. */
  const lookUp = (() => {
    const body = /vec4 logoAt\([^)]*\) \{([\s\S]*?)\n\}/.exec(GROUND_DECLARATIONS)![1];
    const numbers = [...body.matchAll(/^ {2}float (\w+ = .*;)$/gm)].map(
      ([, line]) => `let ${line}`,
    );
    const at = /vec2 at = vec2\((.*), (min.*)\) \/ ([\d.]+);/.exec(body)!;
    const read = /\(at \+ vec2\((.*), (.*)\)\) \* tile/.exec(body)!;
    const tile = /tile = vec2\((.*?), (.*?)\)/.exec(body)!;
    return new Function(
      "p",
      `const { min, max } = Math; ${numbers.join(" ")}
      const at = [(${at[1]}) / ${at[3]}, (${at[2]}) / ${at[3]}];
      if (max(Math.abs(at[0]), Math.abs(at[1])) > 0.5) return null;
      return [(at[0] + ${read[1]}) * ${tile[1]}, (at[1] + ${read[2]}) * ${tile[2]}];`,
    ) as (p: { x: number; y: number }) => [u: number, v: number] | null;
  })();

  it.each([
    ["Blipit's", "third", 0],
    ["the home team's", "first", 1],
  ] as const)("has %s on the side of %s base, upright and not mirrored", (_whose, side, place) => {
    for (const right of [-0.45, 0, 0.3])
      for (const up of [-0.45, 0, 0.3]) {
        const [x, y] = fieldLogoPoint(side, { right, up });
        const [u, v] = lookUp({ x, y })!;
        expect(u).toBeCloseTo((place + 0.5 + right) / 2);
        expect(v).toBeCloseTo(0.5 + up);
      }
  });

  it("leaves the rest of the field alone", () => {
    const past = 0.5 + 0.1 / FIELD_LOGO.size;
    for (const side of ["first", "third"] as const)
      for (const [right, up] of [
        [past, 0],
        [-past, 0],
        [0, past],
        [0, -past],
      ]) {
        const [x, y] = fieldLogoPoint(side, { right, up });
        expect(lookUp({ x, y })).toBeNull();
      }
    expect(lookUp({ x: 0, y: 0 })).toBeNull();
    expect(lookUp({ x: 0, y: -RUBBER_DISTANCE })).toBeNull();
  });

  it("reach the grass, and not the bullpens", () => {
    const logos = new Texture();
    const pictures = { grass: new Texture(), clay: new Texture(), logos };
    const { group, dispose } = createGround(new Texture(), pictures, designFor("x", home), false);
    const painted = group.children.map((mesh) => {
      const { vertexShader, fragmentShader } = ShaderLib.standard;
      const shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, unknown> };
      const material = (mesh as Mesh).material as MeshStandardMaterial;
      material.onBeforeCompile(shader as never, null as never);
      if (shader.uniforms.logoMap) expect(shader.uniforms.logoMap).toEqual({ value: logos });
      return "logoMap" in shader.uniforms;
    });
    // The field, the mound, the bases, and a bullpen for each team.
    expect(painted).toEqual([true, true, false, false, false]);
    expect(GROUND_DECLARATIONS).toMatch(/vec4 logo = logoAt\(p, /);
    expect(GROUND_DECLARATIONS).toMatch(/grass = mix\(grass, logo\.rgb /);
    dispose();
  });
});
