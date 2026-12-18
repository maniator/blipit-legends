import { shotPose } from "production-broadcast/renderer/cameraDirector.ts";
import { createStadium } from "production-broadcast/stadium/index.ts";
import * as THREE from "three";

import { install } from "./three-ez.mjs";
const ball = [0, 1, 0],
  colors = ["#143b78", "#a22e38"];
const names = ["seated", "standing", "pitching", "wide", "overview", "pan", "zoom"];
function getPose(view, frame) {
  if (view === "zoom")
    return shotPose("presentation", ball, [], undefined, {
      kind: "pregame",
      phase: "establishing",
      progress: Math.max(0, Math.min(1, frame / 96)),
    });
  const close = view === "seated" || view === "standing" || view === "pan";
  const cue = close
    ? {
        kind: "changeover",
        phase: "stretch",
        progress: view === "pan" ? 0.5 - 0.5 * Math.cos((frame * Math.PI) / 96) : 0.5,
        halfIndex: 12,
      }
    : undefined;
  return shotPose(close ? "presentation" : view, ball, [], undefined, cue);
}
window.compareCrowd = async function ({ width, height, quality, method, measure, capture }) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  const gl = renderer.getContext();
  const dc = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = dc && gl.getParameter(dc.UNMASKED_RENDERER_WEBGL);
  if (!gpu || /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render/i.test(gpu))
    throw Error("No hardware backend: " + gpu);

  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (g, p, v, f) => {
    throw Error(
      "GLSL " + [g.getProgramInfoLog(p), g.getShaderInfoLog(v), g.getShaderInfoLog(f)].join("\n"),
    );
  };
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.enabled = quality !== "low";
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMappingExposure = 1;
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  document.body.appendChild(renderer.domElement);
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 800);

  const stadium = await createStadium(scene, quality, new AbortController().signal);
  stadium.setTimeOfDay("sunset");
  stadium.setScoreboard({
    home: "Riverside",
    away: "Lakewood",
    homeScore: 3,
    awayScore: 2,
    inning: "7th",
  });
  const sync = install(stadium.group, renderer, method);
  const pixel = new Uint8Array(4);
  function flush() {
    gl.readPixels(2, 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const err = gl.getError();
    if (err !== gl.NO_ERROR || gl.isContextLost())
      throw Error("WebGL error " + err + " lost=" + gl.isContextLost());
  }
  function draw(view, frame) {
    const n = names.indexOf(view);
    if (n < 0) throw Error("Unknown view " + view);
    const rise = view === "standing" || view === "overview" || view === "pan";
    const pose = getPose(view, frame);
    camera.fov = Math.min(76, pose.fov * Math.max(1, Math.min(2, 0.92 / camera.aspect)));
    camera.position.fromArray(pose.position);
    camera.lookAt(...pose.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    stadium.setCrowdFrame({
      time: 10000 * (n + 1) + (frame * 1000) / 60,
      anticipation: view === "pitching" ? 0.8 : 0.12,
      reaction: view === "wide" ? 0.9 : 0,
      stretch: rise ? 1 : 0,
      reducedMotion: false,
      ball,
      colors,
    });
    stadium.setView(camera);
    sync();
    renderer.info.reset();
    renderer.render(scene, camera);
  }
  const frames = [],
    views = {};
  for (const view of names) {
    for (let i = -8; i < 0; i++) draw(view, i);
    flush();
    draw(view, 0);
    const { calls, triangles } = renderer.info.render;
    const batches = [];
    views[view] = { calls, triangles, batches };
    if (capture) {
      for (const n of ["pan", "zoom"].includes(view) ? [0, 72] : [0]) {
        draw(view, n);
        frames.push({ name: view + "-" + n, png: renderer.domElement.toDataURL("image/png") });
      }
    }
    if (!measure) continue;
    for (let i = -6; i < 0; i++) draw(view, i);
    flush();
    for (let b = 0; b < 12; b++) {
      const start = performance.now();
      for (let i = 0; i < 8; i++) draw(view, b * 8 + i);
      flush();
      batches.push((performance.now() - start) / 8);
    }
  }
  draw("pitching", 0);
  draw("zoom", 0);
  let zoomBytes = 0;
  const sub = gl.bufferSubData;
  gl.bufferSubData = function (target, offset, src, start = 0, length = 0) {
    if (target === gl.ARRAY_BUFFER)
      zoomBytes += (length || src.length - start) * src.BYTES_PER_ELEMENT;
    return sub.apply(this, arguments);
  };
  try {
    for (let i = 1; i <= 96; i++) draw("zoom", i);
    flush();
  } finally {
    gl.bufferSubData = sub;
  }
  const textures = renderer.info.memory.textures;
  renderer.dispose();
  return {
    gpu,
    revision: THREE.REVISION,
    views,
    frames,
    textures,
    zoomSubDataBytesPerFrame: zoomBytes / 96,
  };
};
