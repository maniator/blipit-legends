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
  let preset = resolveQuality(preference, { coarsePointer, width: host.clientWidth });
  const resolution = new AdaptiveResolution(1, coarsePointer ? 30 : 60);
  const viability = new FrameViability();

  function resize() {
    const width = Math.max(host.clientWidth, 1);
    const height = Math.max(host.clientHeight, 1);
    resolution.reset(
      targetResolution(preset, { width, height, pixelRatio: window.devicePixelRatio }),
    );
    renderer.setPixelRatio(resolution.value);
    renderer.setSize(width, height, false);
    return { width, height };
  }

  function setQuality(value: GraphicsQuality) {
    preset = resolveQuality(value, { coarsePointer, width: host.clientWidth });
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
    observe(delta: number) {
      if (resolution.observe(delta)) renderer.setPixelRatio(resolution.value);
      return viability.observe(delta, resolution.value <= 0.46);
    },
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
