import type {
  Ballpark,
  CreateBallpark,
  QualityLevel,
  TeamLook,
} from "@blipit/scene3d/renderer/types";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { SceneFrame } from "../renderer/scene/BroadcastScene";
import { BroadcastScene } from "../renderer/scene/BroadcastScene";
import { filmGame } from "./games.testHelper";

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
vi.mock("@blipit/scene3d/renderer/finish/PictureFinish", () => ({
  PictureFinish: { create: () => null },
}));

/** The half innings that the board behind the plate was turned to. */
const turned: number[] = [];
const park: Ballpark = {
  update: () => {},
  react: () => {},
  setScoreboard: () => {},
  watchBall: () => {},
  setPortrait: () => {},
  setReducedMotion: () => {},
  openGate: () => {},
  turnSign: (half: number) => turned.push(half),
  dispose: () => {},
} as unknown as Ballpark;
const look = { primary: "#123456", secondary: "#ffffff", home: true, abbreviation: "HOM" };
const NOTHING_YET: SceneFrame | null = null;

const open = (
  quality: QualityLevel,
  {
    looks = [look, look],
    createBallpark = async () => park,
  }: { looks?: readonly [TeamLook, TeamLook]; createBallpark?: CreateBallpark } = {},
): Promise<BroadcastScene> =>
  BroadcastScene.create(
    {
      canvas: document.createElement("canvas"),
      quality,
      adaptive: true,
      shirtNumbers: {},
      timeOfDay: "day",
      looks,
      identity: "regression",
      baseUrl: "/",
      reducedMotion: false,
      signal: new AbortController().signal,
      onContextLost: () => {},
    },
    { loadCharacterLibrary: null, createBallpark },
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

it("has the home team's own logo drawn for the field, in the colors it plays in", async () => {
  const team = (id: string, primary: string, home: boolean) => ({
    ...look,
    primary,
    home,
    logo: { id, name: "Foxes", city: "Pomona", colors: { primary: "#999999", secondary: "#fff" } },
  });
  const createBallpark = vi.fn<CreateBallpark>(async () => park);
  const looks = [team("ct_away", "#14305e", false), team("ct_home", "#0a7f3c", true)] as const;
  const scene = await open("medium", { looks, createBallpark });
  const { teams, drawFieldLogo } = createBallpark.mock.calls[0][0];
  expect(teams[1]).toBe(looks[1]);
  expect(await drawFieldLogo?.(teams[1])).toMatch(/^<svg .*#0a7f3c/s);
  scene.dispose();
}, 30_000);

it("gives the board behind the plate the half inning of the play on screen, replays included", async () => {
  const scripts = filmGame(42);
  const playIn = (inning: number, atBat: 0 | 1) =>
    scripts.find(({ event: { before } }) => before.inning === inning && before.atBat === atBat)!;
  const [top, bottom, next] = [playIn(1, 0), playIn(1, 1), playIn(2, 0)];
  const scene = await open("medium");
  turned.length = 0;
  for (const script of [top, bottom, next])
    scene.render({ script, time: 1, replaying: false }, "auto", 1 / 60);
  scene.render({ script: top, time: 1, replaying: true }, "auto", 1 / 60);
  expect(turned).toEqual([0, 1, 2, 0]);
  scene.dispose();
});
