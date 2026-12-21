import {
  ACESFilmicToneMapping,
  type Camera,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Matrix4,
  type Mesh,
  PCFShadowMap,
  type PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  type Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";

import type { QualityLevel } from "../types";
import type { Atmosphere } from "./sky";

const SHADOW_SIZE: Record<QualityLevel, number> = {
  low: 1024,
  medium: 2048,
  high: 2048,
  ultra: 4096,
};
const SHADOW_DEPTH = 220;

export interface Lighting {
  group: Group;
  update(camera: Camera): void;
  dispose(): void;
}

/** Lights the scene from the sky itself, so uniforms and helmets pick up its colour. */
const environmentFrom = (
  renderer: WebGLRenderer,
  sky: Mesh,
): { texture: Texture; free(): void } => {
  const generator = new PMREMGenerator(renderer);
  const stage = new Scene();
  const copy = sky.clone();
  stage.add(copy);
  const target = generator.fromScene(stage, 0.02, 0.1, 100);
  generator.dispose();
  return { texture: target.texture, free: () => target.dispose() };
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
  key.shadow.radius = a.floodlights > 0.8 ? 3.5 : 1.6;
  group.add(key, key.target);
  group.add(new HemisphereLight(a.skyLight, a.ground, a.skyFill));
  if (a.floodlights > 0.8 && quality !== "low") {
    // Banks on the other side of the park fill in, as they do at a real night game.
    const fill = new DirectionalLight("#eaf0ff", 1.0);
    fill.position.set(0.7, 0.75, 0.35);
    const back = new DirectionalLight("#eaf0ff", 0.55);
    back.position.set(0.1, 0.7, -0.8);
    group.add(fill, back);
  }

  let environment = environmentFrom(renderer, sky);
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
  // Every light level here assumes a filmic curve; without it the park looks grey and flat.
  renderer.toneMapping = ACESFilmicToneMapping;
  scene.environment = environment.texture;
  scene.environmentIntensity = a.environment;
  const fog = new FogExp2(new Color(a.fogColor), a.fogDensity);
  scene.fog = fog;
  // The browser may drop everything on the GPU; three.js refills it all except drawn textures.
  const redraw = (): void => {
    const ours = scene.environment === environment.texture;
    environment.free();
    environment = environmentFrom(renderer, sky);
    if (ours) scene.environment = environment.texture;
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
    update,
    dispose: () => {
      key.shadow.map?.dispose();
      key.dispose();
      renderer.domElement.removeEventListener("webglcontextrestored", redraw);
      // A replacement park may already be up; leave what it set alone.
      if (scene.environment === environment.texture) {
        scene.environment = before.environment;
        scene.environmentIntensity = before.intensity;
        renderer.shadowMap.enabled = before.shadows;
        renderer.shadowMap.type = before.shadowType;
        renderer.toneMapping = before.curve;
      }
      if (scene.fog === fog) scene.fog = before.fog;
      environment.free();
    },
  };
};

const clamp = (value: number, limit: number): number => Math.min(limit, Math.max(-limit, value));
