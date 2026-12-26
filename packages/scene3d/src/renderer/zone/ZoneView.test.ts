import type { BufferGeometry, Mesh, RawShaderMaterial, WebGLRenderer } from "three";
import { Group, PerspectiveCamera, Scene, Vector2, Vector3 } from "three";
import { expect, it, vi } from "vitest";

import { BALL_RADIUS } from "../../field/geometry";
import { zoneBox } from "../../field/strikeZone";
import { ZoneView } from "./ZoneView";

const HEIGHT = 720;
const pitch = {
  release: 2,
  cross: 2.5,
  zone: zoneBox(1),
  at: (t: number) => [0.6 - (t - 2), 1.8 - (t - 2) ** 2 * 4, -17 + (t - 2) * 33] as const,
};

const setUp = () => {
  const scene = new Scene();
  const view = new ZoneView(scene, { strike: "#ffcb66", ball: "#44cc88" });
  const camera = new PerspectiveCamera(1, 16 / 9, 0.3, 900);
  camera.position.set(-11, 8, -113);
  camera.lookAt(0, 0.9, -0.5);
  camera.updateMatrixWorld();
  const group = scene.children.find((child) => child instanceof Group)!;
  const [box, trail] = group.children as Mesh<BufferGeometry, RawShaderMaterial>[];
  const seen: { visible: boolean; trail: boolean; autoClear: boolean }[] = [];
  const renderer = {
    autoClear: true,
    getDrawingBufferSize: (into: Vector2) => into.set(1280, HEIGHT),
    getPixelRatio: () => 1,
    setRenderTarget: vi.fn(),
    render: () =>
      seen.push({ visible: group.visible, trail: trail.visible, autoClear: renderer.autoClear }),
  };
  const draw = (head: number | null, verdict: "strike" | "ball" | null) =>
    view.draw(renderer as unknown as WebGLRenderer, camera, { pitch, opacity: 0.5, head, verdict });
  return { scene, view, camera, group, box, trail, renderer, seen, draw };
};

it("lies over the finished picture and never shows in the park itself", () => {
  const { group, renderer, seen, draw } = setUp();
  expect(group.visible).toBe(false);
  draw(null, null);
  draw(2.2, null);
  expect(seen).toEqual([
    { visible: true, trail: false, autoClear: false },
    { visible: true, trail: true, autoClear: false },
  ]);
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null);
  expect(group.visible).toBe(false);
  expect(renderer.autoClear).toBe(true);
});

it("puts the mark where the ball crossed, at the size of a ball", () => {
  const { box, trail, camera, draw } = setUp();
  draw(pitch.cross, "ball");
  const [x, y, z] = pitch.at(pitch.cross);
  expect(box.material.uniforms.ball.value.toArray()).toEqual([x, y, BALL_RADIUS]);
  expect(box.material.uniforms.verdict.value).toBe(2);
  const { metre } = box.material.uniforms;
  const top = new Vector3(x, y + BALL_RADIUS, z).project(camera).y;
  const bottom = new Vector3(x, y - BALL_RADIUS, z).project(camera).y;
  expect((2 * BALL_RADIUS * metre.value) / (((top - bottom) / 2) * HEIGHT)).toBeCloseTo(1, 1);

  // The trail's last point is that same place.
  const { position } = trail.geometry.attributes;
  const last = position.count - 1;
  expect(position.getX(last)).toBeCloseTo(x, 5);
  expect(position.getY(last)).toBeCloseTo(y, 5);
  expect(position.getZ(last)).toBeCloseTo(z, 5);
  expect(trail.material.uniforms.head.value).toBe(1);
  draw(pitch.cross, "strike");
  expect(box.material.uniforms.verdict.value).toBe(1);
});

it("works a pitch out once, not on every frame", () => {
  const { trail, draw } = setUp();
  draw(2.1, null);
  const { version } = trail.geometry.attributes.position as unknown as { version: number };
  draw(2.3, null);
  expect(trail.geometry.attributes.position).toMatchObject({ version });
});

it("frees what it holds", () => {
  const { scene, view, box, trail } = setUp();
  const freed = vi.fn();
  for (const mesh of [box, trail]) {
    mesh.geometry.addEventListener("dispose", freed);
    mesh.material.addEventListener("dispose", freed);
  }
  view.dispose();
  expect(freed).toHaveBeenCalledTimes(4);
  expect(scene.children).toHaveLength(0);
});
