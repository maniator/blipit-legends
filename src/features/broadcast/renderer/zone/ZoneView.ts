import { BALL_RADIUS } from "@feat/broadcast/field/geometry";
import type { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  GLSL3,
  Group,
  LinearSRGBColorSpace,
  Mesh,
  RawShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from "three";

import { BOX_FRAGMENT, BOX_VERTEX, TRAIL_FRAGMENT, TRAIL_VERTEX } from "./shaders";
import type { ThrownPitch } from "./thrownPitch";
import type { ZoneShow } from "./zoneShow";

/** Points along the way of a pitch. Between two of them it bends by less than a pixel. */
const POINTS = 40;
/** Width of the box's line as a share of the picture's height, and the least in CSS pixels. */
const LINE = { share: 0.0034, least: 1.5 };
/** Half the trail's width, in balls' radii, at the hand and at the plate. */
const TRAIL = { hand: 0.12, plate: 0.42, least: 0.75 };
/** Metres of dark edge to leave room for round box and ball. */
const MARGIN = 0.04;
const VERDICT = { strike: 1, ball: 2 };

/** Written straight onto the finished picture, so the numbers are the ones the screen gets. */
const ink = (hex: string): Color => new Color().setStyle(hex, LinearSRGBColorSpace);

const graphic = (
  shaders: { vertexShader: string; fragmentShader: string },
  uniforms: Record<string, { value: unknown }>,
): RawShaderMaterial =>
  // Raw, because the same program then serves both the warm-up offscreen and the screen itself.
  new RawShaderMaterial({
    ...shaders,
    uniforms,
    glslVersion: GLSL3,
    transparent: true,
    // A trail may run either way across the picture.
    side: DoubleSide,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

const sheet = (): BufferGeometry => {
  const geometry = new BufferGeometry();
  const corners = new Float32Array([1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]);
  geometry.setAttribute("position", new BufferAttribute(corners, 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return geometry;
};

const ribbon = (): BufferGeometry => {
  const geometry = new BufferGeometry();
  const place = new Float32Array(POINTS * 4);
  const index: number[] = [];
  for (let i = 0; i < POINTS; i++) {
    place.set([-1, i / (POINTS - 1), 1, i / (POINTS - 1)], i * 4);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  geometry.setAttribute("place", new BufferAttribute(place, 2));
  for (const name of ["position", "onward"])
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(POINTS * 6), 3));
  geometry.setIndex(index);
  return geometry;
};

/**
 * The strike zone and the way of a pitch, as television lays them over the picture. Drawn after
 * the finish: the lens must not soften it nor the film curve gray it, and players never hide it.
 */
export class ZoneView {
  private readonly group = new Group();
  private readonly shared = { opacity: { value: 1 } };
  private readonly box = {
    sheet: { value: new Vector4() },
    depth: { value: 0 },
    zone: { value: new Vector4() },
    ball: { value: new Vector3() },
    metre: { value: 1 },
    line: { value: 1 },
    verdict: { value: 0 },
    strike: { value: new Color() },
    miss: { value: new Color() },
  };
  private readonly trail = {
    screen: { value: new Vector2() },
    width: { value: new Vector2() },
    head: { value: 0 },
    ball: { value: new Vector3() },
  };
  private readonly boxMesh: Mesh<BufferGeometry, RawShaderMaterial>;
  private readonly trailMesh: Mesh<BufferGeometry, RawShaderMaterial>;
  private readonly spot = new Vector3();
  private pitch: ThrownPitch | null = null;

  /** `colors` mark what the pitch was. */
  constructor(
    private readonly scene: Scene,
    colors: { strike: string; ball: string },
  ) {
    this.box.strike.value = ink(colors.strike);
    this.box.miss.value = ink(colors.ball);
    this.boxMesh = new Mesh(
      sheet(),
      graphic(
        { vertexShader: BOX_VERTEX, fragmentShader: BOX_FRAGMENT },
        { ...this.shared, ...this.box },
      ),
    );
    this.trailMesh = new Mesh(
      ribbon(),
      graphic(
        { vertexShader: TRAIL_VERTEX, fragmentShader: TRAIL_FRAGMENT },
        { ...this.shared, ...this.trail },
      ),
    );
    this.trailMesh.renderOrder = 1;
    this.group.add(this.boxMesh, this.trailMesh);
    this.boxMesh.frustumCulled = this.trailMesh.frustumCulled = false;
    // Part of the scene only so that its programs are built with the rest behind the loading bar.
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Follows the pitch once; after that only how far the trail has come changes. */
  private follow(pitch: ThrownPitch): void {
    if (pitch === this.pitch) return;
    this.pitch = pitch;
    const { position, onward } = this.trailMesh.geometry.attributes as Record<
      string,
      BufferAttribute
    >;
    const when = (i: number) => pitch.release + ((pitch.cross - pitch.release) * i) / (POINTS - 1);
    for (let i = 0; i < POINTS; i++) {
      // The last point carries on in the direction of the one before.
      const [from, to] = i < POINTS - 1 ? [i, i + 1] : [i - 1, i];
      const [here, a, b] = [pitch.at(when(i)), pitch.at(when(from)), pitch.at(when(to))];
      for (const side of [0, 1]) {
        position.setXYZ(i * 2 + side, here[0], here[1], here[2]);
        onward.setXYZ(i * 2 + side, b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      }
    }
    position.needsUpdate = onward.needsUpdate = true;

    const { zone, cross } = pitch;
    const [x, y] = pitch.at(cross);
    const room = BALL_RADIUS + MARGIN;
    this.box.zone.value.set(zone.left, zone.bottom, zone.right, zone.top);
    this.box.ball.value.set(x, y, BALL_RADIUS);
    this.box.depth.value = zone.z;
    this.box.sheet.value.set(
      Math.min(zone.left - MARGIN, x - room),
      Math.min(zone.bottom - MARGIN, y - room),
      Math.max(zone.right + MARGIN, x + room),
      Math.max(zone.top + MARGIN, y + room),
    );
  }

  /** Lays the graphics over the picture that is on the canvas. */
  draw(renderer: WebGLRenderer, camera: PerspectiveCamera, show: ZoneShow): void {
    const { pitch, opacity, head, verdict } = show;
    this.follow(pitch);
    const { box, trail, spot } = this;
    const screen = renderer.getDrawingBufferSize(trail.screen.value);
    const ratio = renderer.getPixelRatio();
    this.shared.opacity.value = opacity;
    const [x, y, z] = pitch.at(head ?? pitch.release);
    spot.set(x, y, pitch.zone.z);
    // Pixels in a metre at the plate; at the ball there are a few more of them.
    const tangent = Math.tan((camera.fov * Math.PI) / 360);
    const across = screen.y / (2 * tangent);
    box.metre.value = across / camera.position.distanceTo(spot);
    box.line.value = Math.max(LINE.least * ratio, LINE.share * screen.y);
    box.verdict.value = verdict ? VERDICT[verdict] : 0;

    this.trailMesh.visible = head !== null;
    if (head !== null) {
      trail.head.value = (head - pitch.release) / (pitch.cross - pitch.release);
      spot.set(x, y, z);
      const radius = (BALL_RADIUS * across) / camera.position.distanceTo(spot);
      spot.project(camera);
      trail.ball.value.set(((spot.x + 1) / 2) * screen.x, ((spot.y + 1) / 2) * screen.y, radius);
      const least = TRAIL.least * ratio;
      trail.width.value.set(
        Math.max(least, radius * TRAIL.hand),
        Math.max(least, radius * TRAIL.plate),
      );
    }

    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    this.group.visible = true;
    renderer.render(this.group, camera);
    this.group.visible = false;
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const mesh of [this.boxMesh, this.trailMesh]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
