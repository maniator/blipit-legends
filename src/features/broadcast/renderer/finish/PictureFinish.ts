import type { QualityLevel } from "@feat/broadcast/renderer/types";
import type { PerspectiveCamera, Scene, Texture, WebGLRenderer } from "three";
import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  DepthTexture,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoToneMapping,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector4,
  WebGLRenderTarget,
} from "three";

import { BACKDROP, COVER, GLOW, OCCLUSION, PICTURE, SOFTEN, SPREAD } from "./shaders";

interface Recipe {
  /** Smooths edges in the main picture. */
  samples: number;
  occlusion: number;
  blur: number;
}

const RECIPES: Partial<Record<QualityLevel, Recipe>> = {
  medium: { samples: 4, occlusion: 8, blur: 18 },
  high: { samples: 4, occlusion: 14, blur: 22 },
  ultra: { samples: 4, occlusion: 20, blur: 32 },
};

export interface Focus {
  /** Metres to whatever the shot is about. */
  metres: number;
  /** 0 keeps everything sharp, as a wide lens does. */
  strength: number;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Long lenses and close subjects throw the background out of focus; wide shots do not. */
export const focusFor = (metres: number, fov: number): Focus => ({
  metres,
  strength: Math.max(smoothstep(17, 5, fov), smoothstep(15, 7, metres) * smoothstep(52, 34, fov)),
});

/**
 * Draws the scene and develops it: soft shade where things touch, a lens with depth, glow and
 * grade. The finished picture is on the canvas when `render` returns.
 */
export class PictureFinish {
  private readonly main: WebGLRenderTarget;
  private readonly shade: readonly [WebGLRenderTarget, WebGLRenderTarget];
  private readonly backdrop: WebGLRenderTarget;
  private readonly glow: readonly [WebGLRenderTarget, WebGLRenderTarget];
  private readonly targets: WebGLRenderTarget[];
  private readonly programs: Record<
    "occlusion" | "soften" | "backdrop" | "bright" | "spread" | "picture",
    ShaderMaterial
  >;
  private readonly lens = { value: new Vector4() };
  private readonly focus = { value: new Vector2(1, 0) };
  private readonly plane: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly eye = new Camera();
  private readonly size = new Vector2();
  private seed = 0;

  /** Null when this device or quality level draws straight to the screen. */
  static create(renderer: WebGLRenderer, quality: QualityLevel): PictureFinish | null {
    const recipe = RECIPES[quality];
    const floats = renderer.extensions.has("EXT_color_buffer_float");
    return recipe && floats ? new PictureFinish(renderer, recipe) : null;
  }

  private constructor(
    private readonly renderer: WebGLRenderer,
    recipe: Recipe,
  ) {
    const target = (type: typeof HalfFloatType | typeof UnsignedByteType) =>
      new WebGLRenderTarget(1, 1, {
        type,
        depthBuffer: false,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
      });
    this.main = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: recipe.samples });
    this.main.depthTexture = new DepthTexture(1, 1, FloatType);
    this.shade = [target(UnsignedByteType), target(UnsignedByteType)];
    this.backdrop = target(HalfFloatType);
    this.glow = [target(HalfFloatType), target(HalfFloatType)];
    this.targets = [this.main, ...this.shade, this.backdrop, ...this.glow];

    const depth = { value: this.main.depthTexture as Texture };
    const { lens, focus } = this;
    const program = (
      fragmentShader: string,
      uniforms: Record<string, { value: unknown }>,
      defines: Record<string, number> = {},
    ) =>
      new ShaderMaterial({
        vertexShader: COVER,
        fragmentShader,
        defines,
        depthTest: false,
        depthWrite: false,
        toneMapped: true,
        uniforms: { texel: { value: new Vector2() }, depth, lens, focus, ...uniforms },
      });
    const colour = { value: this.main.texture };
    this.programs = {
      occlusion: program(OCCLUSION, {}, { SAMPLES: recipe.occlusion }),
      soften: program(SOFTEN, { source: { value: this.shade[0].texture } }),
      backdrop: program(BACKDROP, { source: colour }),
      bright: program(GLOW, { source: colour }),
      spread: program(SPREAD, { source: { value: null }, along: { value: new Vector2() } }),
      picture: program(
        PICTURE,
        {
          source: colour,
          shade: { value: this.shade[1].texture },
          backdrop: { value: this.backdrop.texture },
          glow: { value: this.glow[0].texture },
          seed: { value: 0 },
        },
        { TAPS: recipe.blur },
      ),
    };
    // One oversized triangle covers the screen without a seam down the middle.
    const corners = new BufferGeometry();
    corners.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    );
    this.plane = new Mesh(corners, this.programs.picture);
    this.plane.frustumCulled = false;
  }

  /** Where the scene itself is drawn, before it is developed. */
  get exposure(): WebGLRenderTarget {
    return this.main;
  }

  private fit(): void {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size);
    if (this.main.width === x && this.main.height === y) return;
    const part = (n: number) => [Math.max(1, Math.ceil(x / n)), Math.max(1, Math.ceil(y / n))];
    this.main.setSize(x, y);
    for (const [target, n] of [
      [this.shade[0], 2],
      [this.shade[1], 2],
      [this.backdrop, 2],
      [this.glow[0], 6],
      [this.glow[1], 6],
    ] as const) {
      const [width, height] = part(n);
      target.setSize(width, height);
    }
  }

  private pass(program: ShaderMaterial, into: WebGLRenderTarget | null): void {
    const { width, height } = into ?? this.main;
    (program.uniforms.texel.value as Vector2).set(1 / width, 1 / height);
    this.plane.material = program;
    this.renderer.setRenderTarget(into);
    this.renderer.render(this.plane, this.eye);
  }

  private spread(from: WebGLRenderTarget, into: WebGLRenderTarget, x: number, y: number): void {
    const { spread } = this.programs;
    spread.uniforms.source.value = from.texture;
    (spread.uniforms.along.value as Vector2).set(x / from.width, y / from.height);
    this.pass(spread, into);
  }

  render(scene: Scene, camera: PerspectiveCamera, focus: Focus): void {
    const { renderer, programs } = this;
    this.fit();
    renderer.setRenderTarget(this.main);
    renderer.render(scene, camera);

    const tangent = Math.tan((camera.fov * Math.PI) / 360);
    this.lens.value.set(camera.near, camera.far, tangent * camera.aspect, tangent);
    this.focus.value.set(focus.metres, focus.strength);
    // Only the last pass goes through the film curve.
    const curve = renderer.toneMapping;
    renderer.toneMapping = NoToneMapping;
    this.pass(programs.occlusion, this.shade[0]);
    this.pass(programs.soften, this.shade[1]);
    if (focus.strength > 0.02) this.pass(programs.backdrop, this.backdrop);
    this.pass(programs.bright, this.glow[0]);
    for (const reach of [1, 2.4]) {
      this.spread(this.glow[0], this.glow[1], reach, 0);
      this.spread(this.glow[1], this.glow[0], 0, reach);
    }
    renderer.toneMapping = curve;
    this.seed = (this.seed + 7.13) % 97;
    programs.picture.uniforms.seed.value = this.seed;
    this.pass(programs.picture, null);
  }

  dispose(): void {
    this.main.depthTexture?.dispose();
    this.targets.forEach((target) => target.dispose());
    Object.values(this.programs).forEach((program) => program.dispose());
    this.plane.geometry.dispose();
  }
}
