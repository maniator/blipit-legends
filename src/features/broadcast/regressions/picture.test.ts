import type { SceneFrame } from "@feat/broadcast/renderer/scene/BroadcastScene";
import { BroadcastScene } from "@feat/broadcast/renderer/scene/BroadcastScene";
import type { Ballpark, QualityLevel } from "@feat/broadcast/renderer/types";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** What the drawing surface was told to do, in order. */
const calls: string[] = [];
let ratio = 0;

vi.mock("three", async (original) => {
  class Recorder {
    toneMapping = 0;
    toneMappingExposure = 1;
    shadowMap = {};
    info = { autoReset: true, reset: () => {}, render: { calls: 0, triangles: 0 } };
    compileAsync = async () => {};
    initTexture = () => {};
    getRenderTarget = () => null;
    setRenderTarget = () => {};
    clear = () => {};
    dispose = () => {};
    setPixelRatio = (value: number) => {
      ratio = value;
      calls.push("wipe");
    };
    setSize = () => calls.push("wipe");
    render = () => calls.push("draw");
  }
  return { ...(await original<typeof import("three")>()), WebGLRenderer: Recorder };
});
vi.mock("@feat/broadcast/renderer/finish/PictureFinish", () => ({
  PictureFinish: { create: () => null },
  focusFor: () => ({ metres: 1, strength: 0 }),
}));

const park: Ballpark = {
  update: () => {},
  react: () => {},
  setScoreboard: () => {},
  watchBall: () => {},
  setPortrait: () => {},
  setReducedMotion: () => {},
  dispose: () => {},
} as unknown as Ballpark;
const look = { primary: "#123456", secondary: "#ffffff", home: true, abbreviation: "HOM" };
const NOTHING_YET: SceneFrame | null = null;

const open = (quality: QualityLevel): Promise<BroadcastScene> =>
  BroadcastScene.create(
    {
      canvas: document.createElement("canvas"),
      quality,
      adaptive: true,
      timeOfDay: "day",
      looks: [look, look],
      identity: "regression",
      baseUrl: "/",
      reducedMotion: false,
      signal: new AbortController().signal,
      onContextLost: () => {},
    },
    { loadCharacterLibrary: null, createBallpark: async () => park },
  );

beforeEach(() => {
  calls.length = 0;
  ratio = 0;
  vi.stubGlobal("devicePixelRatio", 3);
});
afterEach(() => vi.unstubAllGlobals());

/** Feeds enough slow frames for the picture to give up all the sharpness it may. */
const struggle = (scene: BroadcastScene): void => {
  for (let i = 0, slow = 0.4; i < 45 * 12; i++) {
    // Every cut helps a little, so it keeps cutting.
    if (i % 45 === 0) slow *= 0.85;
    scene.measure(slow);
  }
};

/** Reported: skipped frames. Changing size wipes the canvas, which showed as a blank frame. */
it("never leaves a wiped canvas on screen when the size or sharpness changes", async () => {
  const scene = await open("medium");
  calls.length = 0;
  scene.resize(390, 700);
  struggle(scene);
  scene.resize(700, 390);
  expect(calls).toEqual([]);
  scene.render(NOTHING_YET, "auto", 1 / 60);
  expect(calls).toEqual(["wipe", "wipe", "draw"]);
  scene.dispose();
});

/** Reported from a phone: the picture looked pixelated. */
it.each<[QualityLevel, number]>([
  ["low", 1.2],
  ["medium", 1.5],
  ["high", 1.5],
  ["ultra", 1.5],
])("stays sharp on a struggling phone at %s quality", async (quality, least) => {
  const scene = await open(quality);
  scene.resize(390, 700);
  scene.render(NOTHING_YET, "auto", 1 / 60);
  const sharpest = ratio;
  struggle(scene);
  scene.render(NOTHING_YET, "auto", 1 / 60);
  expect(ratio).toBeLessThan(sharpest);
  expect(ratio).toBeGreaterThanOrEqual(least);
  scene.dispose();
});
