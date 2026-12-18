import { CAPTURE_SCALE, FIELD_HEIGHT, WIDTH } from "@feat/gameplay/broadcast/pip/layout";
import { ACESFilmicToneMapping, PCFSoftShadowMap, SRGBColorSpace, WebGLRenderer } from "three";

import {
  AdaptiveResolution,
  FrameViability,
  type GraphicsQuality,
  resolveQuality,
  targetResolution,
} from "./quality";

export function makeGraphics(host: HTMLElement, preference: GraphicsQuality) {
  // Three.js uses WebGL 2. Its constructor throws if the browser denies a context.
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  // A failed shader link otherwise produces a broken/blank scene. Throw
  // into the renderer's existing graceful Classic fallback path.
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = () => {
    throw new Error("Could not link a 3D shader on this graphics device.");
  };
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMappingExposure = 1;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", "3D baseball field");
  canvas.setAttribute("data-testid", "broadcast-canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  // Software WebGL may spend seconds on the first full-resolution shadow
  // map before adaptive resolution has any samples. Keep detection local.
  const gl = renderer.getContext();
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  const software = Boolean(
    info &&
    /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render/i.test(
      String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)),
    ),
  );
  const choose = (value: GraphicsQuality) =>
    software && value === "automatic"
      ? "low"
      : resolveQuality(value, { coarsePointer, width: host.clientWidth });
  let preset = choose(preference);
  const resolution = new AdaptiveResolution(1, coarsePointer ? 30 : 60);
  const viability = new FrameViability();

  function resize(floatingOnly = false) {
    // Give the sole visible field its own aspect, even if the opener is in
    // portrait or fullscreen. On touch devices render one pixel per logical
    // field pixel and keep the score rail at the full capture resolution.
    const width = floatingOnly ? WIDTH * CAPTURE_SCALE : Math.max(host.clientWidth, 1);
    const height = floatingOnly ? FIELD_HEIGHT * CAPTURE_SCALE : Math.max(host.clientHeight, 1);
    const ratio =
      software && preset === "low"
        ? Math.min(0.6, window.devicePixelRatio)
        : window.devicePixelRatio;
    resolution.reset(
      targetResolution(preset, {
        width,
        height,
        pixelRatio: floatingOnly ? Math.min(coarsePointer ? 1 / CAPTURE_SCALE : 1, ratio) : ratio,
      }),
    );
    renderer.setPixelRatio(resolution.value);
    renderer.setSize(width, height, false);
    return { width, height };
  }

  function setQuality(value: GraphicsQuality) {
    preset = choose(value);
    renderer.shadowMap.enabled = preset !== "low";
    return preset;
  }

  setQuality(preference);
  return {
    renderer,
    canvas,
    frameBudget: 1000 / (coarsePointer ? 30 : 60),
    resize,
    setQuality,
    get preset() {
      return preset;
    },
    observe(delta: number, budget?: number) {
      if (resolution.observe(delta, budget)) renderer.setPixelRatio(resolution.value);
      return viability.observe(delta, resolution.value <= 0.46);
    },
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
