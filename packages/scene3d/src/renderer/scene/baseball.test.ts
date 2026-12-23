import { Mesh, PerspectiveCamera, Scene } from "three";
import { describe, expect, it } from "vitest";

import { BALL_RADIUS } from "../../field/geometry";
import { seamPoint, STITCHES } from "../../field/seam";
import type { BallSegment } from "../../timeline/types";
import { BallView } from "./BallView";
import { baseballMaterial, baseballShape } from "./baseball";

const DEAD: BallSegment[] = [{ t0: 0, t1: 9, kind: "dead", at: [0, 1, 0] }];

describe("the seam of a baseball", () => {
  const points = Array.from({ length: 1000 }, (_, i) => seamPoint(i / 1000));
  const apart = (i: number, j: number) => Math.hypot(...points[i].map((v, n) => v - points[j][n]));

  it("is as long as a real one, about 44 cm", () => {
    const long = points.reduce((sum, _, i) => sum + apart(i, (i + 1) % 1000), 0) * BALL_RADIUS;
    expect(long).toBeGreaterThan(0.41);
    expect(long).toBeLessThan(0.46);
  });

  it("comes within about an inch of itself and never crosses", () => {
    let narrowest = Infinity;
    for (let i = 0; i < 1000; i += 5)
      for (let j = i + 120; j < Math.min(1000, i + 880); j++)
        narrowest = Math.min(narrowest, apart(i, j) * BALL_RADIUS);
    expect(narrowest).toBeGreaterThan(0.022);
    expect(narrowest).toBeLessThan(0.031);
  });
});

describe("the ball that is drawn", () => {
  const shape = baseballShape();
  const [at, seam] = [shape.getAttribute("position"), shape.getAttribute("seam")];

  it("has the size of a baseball all round", () => {
    for (let i = 0; i < at.count; i++)
      expect(Math.hypot(at.getX(i), at.getY(i), at.getZ(i))).toBeCloseTo(BALL_RADIUS, 6);
  });

  it("counts every stitch once, without a tear where the seam closes", () => {
    let [first, last] = [Infinity, -Infinity];
    for (let i = 0; i < seam.count; i += 3) {
      const corners = [0, 1, 2].map((n) => [seam.getX(i + n), seam.getY(i + n)]);
      const beside = Math.min(...corners.map(([, aside]) => Math.abs(aside)));
      if (beside > 0.12) continue;
      const stitches = corners.map(([stitch]) => stitch);
      expect(Math.max(...stitches) - Math.min(...stitches)).toBeLessThan(6);
      first = Math.min(first, ...stitches);
      last = Math.max(last, ...stitches);
    }
    expect(last - first).toBeGreaterThan(STITCHES - 1);
    expect(last - first).toBeLessThan(STITCHES + 6);
  });

  it("is sewn on both sides of the seam", () => {
    const sides = Array.from({ length: seam.count }, (_, i) => Math.sign(seam.getY(i)));
    const left = sides.filter((side) => side < 0).length / sides.length;
    expect(left).toBeGreaterThan(0.45);
    expect(left).toBeLessThan(0.55);
  });

  it("finds every place in three's shader where it adds the stitches", async () => {
    const { ShaderLib } = await import("three");
    const material = baseballMaterial();
    const { vertexShader, fragmentShader } = ShaderLib.standard;
    const shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, unknown> };
    material.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain("vSeam = seam");
    for (const part of ["threadOf(vSeam", "0.85, thread", "bumped(-vView", "*= diffuseColor.rgb;"])
      expect(shader.fragmentShader).toContain(part);
    expect(shader.uniforms.smear).toBe(material.userData.smear);
  });

  it("turns, blurs with its spin, and glows only from afar", () => {
    const scene = new Scene();
    const view = new BallView(scene);
    const mesh = scene.children[0] as Mesh<never, ReturnType<typeof baseballMaterial>>;
    const camera = new PerspectiveCamera(30, 1);
    const turned = () => ({ turn: [0, 1, 0, 0] as const, spin: 240, axis: [1, 0, 0] as const });
    camera.position.set(0, 1, 1);
    view.update([0, 1, 0], { ball: DEAD, time: 1, turned }, camera);
    expect(mesh.quaternion.toArray()).toEqual([0, 1, 0, 0]);
    const live = mesh.material.userData.smear.value.length();
    const near = mesh.material.emissiveIntensity;
    view.update([0, 1, 0], { ball: DEAD, time: 1, turned, rate: 0.25 }, camera);
    expect(live).toBeCloseTo(0.12);
    expect(mesh.material.userData.smear.value.length()).toBeCloseTo(live / 4);
    camera.position.set(0, 1, 120);
    const unseen = () => expect.fail("too far away to see how it is turned");
    view.update([0, 1, 0], { ball: DEAD, time: 1, turned: unseen }, camera);
    expect(near).toBeLessThan(0.1);
    expect(mesh.material.emissiveIntensity).toBeCloseTo(0.25);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
