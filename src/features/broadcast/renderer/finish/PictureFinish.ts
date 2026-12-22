import type { QualityLevel } from "@feat/broadcast/renderer/types";
import type { PerspectiveCamera, Scene, Texture, WebGLRenderer } from "three";
import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  Color,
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

import { BACKDROP, COVER, GLOW, OCCLUSION, PICTURE, SMEAR, SOFTEN, SPREAD } from "./shaders";
import { Swing } from "./Swing";

interface Recipe {
  /** Smooths edges in the main picture. */
  samples: number;
  occlusion: number;
  /** Samples across a blur. */
  blur: number;
  /** How much edges are crisped, as a television camera does. */
  crisp: number;
}

const RECIPES: Partial<Record<QualityLevel, Recipe>> = {
  medium: { samples: 4, occlusion: 8, blur: 18, crisp: 0.4 },
  high: { samples: 4, occlusion: 14, blur: 22, crisp: 0.5 },
  ultra: { samples: 4, occlusion: 20, blur: 32, crisp: 0.5 },
};

export interface Focus {
  /** Metres to whatever the shot is about. */
  metres: number;
  /** How far something infinitely distant spreads, as a share of the picture's height. */
  blur: number;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Effects left out, such as "shade,blur,glow", to time what each one costs on a real device. */
const SWITCHED_OFF = "broadcastFinishOff";

/** Width of the lens opening in metres: a shoulder camera up close, a long box lens far away. */
const opening = (metres: number): number => 0.045 + 0.055 * smoothstep(15, 60, metres);
/** Past this a background turns to soup. */
const SOFTEST = 0.015;

/** What the lens does to the background follows from its opening and how much it takes in. */
export const focusFor = (metres: number, fov: number): Focus => {
  const height = 2 * metres * Math.tan((fov * Math.PI) / 360);
  return { metres, blur: Math.min(SOFTEST, opening(metres) / 2 / Math.max(0.1, height)) };
};

/**
 * Draws the scene and develops it: soft shade where things touch, a lens with depth, glow and
 * grade. The finished picture is on the canvas when `render` returns.
 */
export class PictureFinish {
  private readonly main: WebGLRenderTarget;
  private readonly shade: readonly [WebGLRenderTarget, WebGLRenderTarget];
  private readonly backdrop: WebGLRenderTarget;
  private readonly smeared: WebGLRenderTarget;
  private readonly glow: readonly [WebGLRenderTarget, WebGLRenderTarget];
  private readonly targets: WebGLRenderTarget[];
  private readonly programs: Record<
    "occlusion" | "soften" | "backdrop" | "smear" | "bright" | "spread" | "picture",
    ShaderMaterial
  >;
  private readonly lens = { value: new Vector4() };
  private readonly focus = { value: new Vector2(1, 0) };
  private readonly plane: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly eye = new Camera();
  private readonly size = new Vector2();
  private readonly swing = new Swing();
  private readonly kept = new Color();
  private readonly plain = new Color();
  private seed = 0;
  private readonly off = new Set((localStorage.getItem(SWITCHED_OFF) ?? "").split(","));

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
    this.smeared = target(HalfFloatType);
    this.glow = [target(HalfFloatType), target(HalfFloatType)];
    this.targets = [this.main, ...this.shade, this.backdrop, this.smeared, ...this.glow];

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
      backdrop: program(BACKDROP, { source: colour, swing: this.swing.amount }),
      smear: program(
        SMEAR,
        {
          source: { value: this.backdrop.texture },
          swing: this.swing.amount,
          before: this.swing.before,
        },
        { TAPS: recipe.blur },
      ),
      bright: program(GLOW, { source: colour }),
      spread: program(SPREAD, { source: { value: null }, along: { value: new Vector2() } }),
      picture: program(
        PICTURE,
        {
          source: colour,
          shade: { value: this.shade[1].texture },
          smeared: { value: this.smeared.texture },
          glow: { value: this.glow[0].texture },
          seed: { value: 0 },
          swing: this.swing.amount,
          before: this.swing.before,
        },
        { CRISP: recipe.crisp },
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
      [this.smeared, 2],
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

  private shine(): void {
    this.pass(this.programs.bright, this.glow[0]);
    for (const reach of [1, 2.4]) {
      this.spread(this.glow[0], this.glow[1], reach, 0);
      this.spread(this.glow[1], this.glow[0], 0, reach);
    }
  }

  private fill(target: WebGLRenderTarget, level: number): void {
    const { renderer } = this;
    renderer.setRenderTarget(target);
    renderer.getClearColor(this.kept);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(this.plain.setScalar(level), 1);
    renderer.clear();
    renderer.setClearColor(this.kept, alpha);
  }

  render(scene: Scene, camera: PerspectiveCamera, focus: Focus, dt: number): void {
    const { renderer, programs } = this;
    this.fit();
    renderer.setRenderTarget(this.main);
    renderer.render(scene, camera);

    const tangent = Math.tan((camera.fov * Math.PI) / 360);
    this.lens.value.set(camera.near, camera.far, tangent * camera.aspect, tangent);
    this.focus.value.set(focus.metres, focus.blur);
    this.swing.follow(camera, dt);
    if (this.off.has("blur")) this.focus.value.y = this.swing.amount.value = 0;
    // Only the last pass goes through the film curve.
    const curve = renderer.toneMapping;
    renderer.toneMapping = NoToneMapping;
    if (this.off.has("shade")) this.fill(this.shade[1], 1);
    else {
      this.pass(programs.occlusion, this.shade[0]);
      this.pass(programs.soften, this.shade[1]);
    }
    if (this.focus.value.y > 0.0006 || this.swing.amount.value > 0) {
      this.pass(programs.backdrop, this.backdrop);
      this.pass(programs.smear, this.smeared);
    }
    if (this.off.has("glow")) this.fill(this.glow[0], 0);
    else this.shine();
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
