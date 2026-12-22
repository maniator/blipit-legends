import {
  type Camera,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Matrix4,
  type Mesh,
  type Object3D,
  PCFShadowMap,
  type PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  type Scene,
  type ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";

import { loadFilm } from "../finish/filmCurve";
import type { QualityLevel } from "../types";
import type { Atmosphere } from "./sky";

const SHADOW_SIZE: Record<QualityLevel, number> = {
  low: 1024,
  medium: 2048,
  high: 2048,
  ultra: 4096,
};
const SHADOW_DEPTH = 220;
const LOW_NIGHT = 1.7;

export interface Lighting {
  group: Group;
  /** Takes the light from the finished park. Call once everything is in the scene. */
  settle(park: Object3D): void;
  update(camera: Camera): void;
  dispose(): void;
}

/** Eye height near the middle of the infield, where the light on players is measured. */
const MIDFIELD = new Vector3(0, 1.4, -12);

/**
 * Photographs the finished park from the infield and lights everything with it: green from the
 * grass, shade from the stands, sky only from above. Lit by the sky alone, players glowed evenly
 * from every side, because no ground or stand ever got in its way.
 */
const environmentFrom = (
  renderer: WebGLRenderer,
  scene: Scene,
  park: Object3D,
  sky: Mesh,
): { texture: Texture; free(): void } => {
  const generator = new PMREMGenerator(renderer);
  // Only the park counts, not whoever happens to be standing in it, and not the sun itself, which
  // already has a light of its own.
  const hidden = scene.children.filter((o) => o !== park && o.visible);
  hidden.forEach((o) => (o.visible = false));
  const sun = (sky.material as ShaderMaterial).uniforms.disc!;
  sun.value = 0;
  const previous = scene.environment;
  // Bounced once: the first picture lights the shaded stands that the second one records.
  const first = generator.fromScene(scene, 0.02, 0.5, 600, { position: MIDFIELD });
  scene.environment = first.texture;
  const second = generator.fromScene(scene, 0.02, 0.5, 600, { position: MIDFIELD });
  first.dispose();
  scene.environment = previous;
  sun.value = 1;
  hidden.forEach((o) => (o.visible = true));
  generator.dispose();
  return { texture: second.texture, free: () => second.dispose() };
};

export const createLighting = (
  scene: Scene,
  renderer: WebGLRenderer,
  quality: QualityLevel,
  a: Atmosphere,
  sky: Mesh,
): Lighting => {
  const group = new Group();
  const key = new DirectionalLight(a.sunColor, a.sunPower);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(SHADOW_SIZE[quality]);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  // Wider than this, the few samples of a soft edge come apart into dots.
  key.shadow.radius = a.floodlights > 0.8 ? 1.8 : 1;
  group.add(key, key.target);
  // Stands in for the park's own light until `settle`, and for the picture that takes it.
  const early = new HemisphereLight(a.skyLight, a.ground, a.skyFill + 0.9);
  group.add(early);
  // Sunlit ground lights faces from below, or eyes disappear under every brim.
  group.add(new HemisphereLight("#000000", a.bounceColor, a.bounce));
  const night = a.floodlights > 0.8;
  // Low goes without the far banks below; more light from all around keeps its stands visible.
  const ambient = a.environment * (night && quality === "low" ? LOW_NIGHT : 1);
  if (night && quality !== "low") {
    // Banks on the other side of the park fill in, as they do at a real night game.
    const fill = new DirectionalLight("#eaf0ff", 1.5);
    fill.position.set(0.4, 0.6, 0.75);
    const back = new DirectionalLight("#eaf0ff", 0.55);
    back.position.set(0.1, 0.7, -0.8);
    group.add(fill, back);
  }

  let environment: ReturnType<typeof environmentFrom> | null = null;
  let settled: Object3D | null = null;
  const before = {
    environment: scene.environment,
    intensity: scene.environmentIntensity,
    fog: scene.fog,
    shadows: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type,
    curve: renderer.toneMapping,
  };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Every light level here assumes this curve; without it the park looks grey and flat.
  loadFilm(renderer);
  scene.environmentIntensity = ambient;
  const fog = new FogExp2(new Color(a.fogColor), a.fogDensity);
  scene.fog = fog;
  const settle = (park: Object3D): void => {
    settled = park;
    const old = environment;
    const ours = !old || scene.environment === old.texture;
    early.visible = true;
    scene.environmentIntensity = 1;
    environment = environmentFrom(renderer, scene, park, sky);
    early.visible = false;
    scene.environmentIntensity = ambient;
    if (ours) scene.environment = environment.texture;
    old?.free();
  };
  // The browser may drop everything on the GPU; three.js refills it all except drawn textures.
  const redraw = (): void => {
    if (settled) settle(settled);
  };
  renderer.domElement.addEventListener("webglcontextrestored", redraw);

  const ray = new Raycaster();
  const centre = new Vector3();
  const corner = new Vector2();
  const point = new Vector3();
  const toLight = new Matrix4().lookAt(a.sun, new Vector3(), new Vector3(0, 1, 0));
  const fromLight = toLight.clone().invert();

  /** Covers what the camera can see of the field, no more, so shadows stay sharp. */
  const update = (camera: Camera): void => {
    const hits: Vector3[] = [];
    for (const [x, y] of [
      [0, -0.1],
      [-1, -1],
      [1, -1],
      [-1, 0.25],
      [1, 0.25],
    ] as const) {
      // prettier-ignore
      ray.setFromCamera(corner.set(x, y), camera as PerspectiveCamera);
      const { origin, direction } = ray.ray;
      const reach = direction.y < -0.002 ? Math.min(190, -origin.y / direction.y) : 120;
      point.copy(direction).multiplyScalar(reach).add(origin);
      point.set(clamp(point.x, 95), 0, Math.min(35, Math.max(-125, point.z)));
      hits.push(point.clone());
    }
    centre.set(0, 0, 0);
    hits.forEach((p) => centre.addScaledVector(p, 1 / hits.length));
    const spread = Math.max(...hits.map((p) => p.distanceTo(centre)));
    // Coarse steps, so the shadow edges do not crawl while the camera drifts.
    const radius = Math.min(120, Math.max(14, Math.ceil((spread * 1.05) / 6) * 6));
    const texel = (radius * 2) / key.shadow.mapSize.x;
    centre.applyMatrix4(fromLight);
    centre.set(
      Math.round(centre.x / texel) * texel,
      Math.round(centre.y / texel) * texel,
      centre.z,
    );
    centre.applyMatrix4(toLight);
    key.target.position.copy(centre);
    key.position.copy(centre).addScaledVector(a.sun, SHADOW_DEPTH / 2);
    const lens = key.shadow.camera;
    if (lens.right !== radius) {
      lens.left = lens.bottom = -radius;
      lens.right = lens.top = radius;
      lens.near = 1;
      lens.far = SHADOW_DEPTH;
      lens.updateProjectionMatrix();
    }
  };

  return {
    group,
    settle,
    update,
    dispose: () => {
      key.shadow.map?.dispose();
      key.dispose();
      renderer.domElement.removeEventListener("webglcontextrestored", redraw);
      // A replacement park may already be up; leave what it set alone.
      if (!environment || scene.environment === environment.texture) {
        scene.environment = before.environment;
        scene.environmentIntensity = before.intensity;
        renderer.shadowMap.enabled = before.shadows;
        renderer.shadowMap.type = before.shadowType;
        renderer.toneMapping = before.curve;
      }
      if (scene.fog === fog) scene.fog = before.fog;
      environment?.free();
    },
  };
};

const clamp = (value: number, limit: number): number => Math.min(limit, Math.max(-limit, value));
