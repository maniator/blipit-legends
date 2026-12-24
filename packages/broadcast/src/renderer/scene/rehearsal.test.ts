import { SHARP } from "@blipit/scene3d/renderer/finish/optics";
import type { Ballpark, Character, CharacterLibrary } from "@blipit/scene3d/renderer/types";
import { Group, Scene, WebGLRenderTarget } from "three";
import { beforeEach, expect, it, vi } from "vitest";

import { ActorPool } from "./ActorPool";
import { BroadcastScene } from "./BroadcastScene";

/** What happened while the scene was opening, in order. */
const log: string[] = [];
const exposure = new WebGLRenderTarget(1, 1);
let finished = true;
let drawing: () => void = () => {};
let building: () => void = () => {};
const contextLost = vi.fn();

vi.mock("three", async (original) => {
  class Recorder {
    shadowMap = {};
    info = { autoReset: true, reset: () => {}, render: { calls: 0, triangles: 0 } };
    target: unknown = null;
    getRenderTarget = () => this.target;
    setRenderTarget = (target: unknown) => (this.target = target);
    compileAsync = async () => {
      log.push(this.target === exposure ? "build offscreen" : "build");
      building();
    };
    initTexture = () => {};
    setPixelRatio = () => {};
    setSize = (width: number, height: number) => log.push(`size ${width}x${height}`);
    render = () => log.push("draw");
    clear = () => log.push("clear");
    dispose = () => log.push("free renderer");
  }
  return { ...(await original<typeof import("three")>()), WebGLRenderer: Recorder };
});
vi.mock("@blipit/scene3d/renderer/finish/PictureFinish", () => ({
  PictureFinish: {
    create: () =>
      finished
        ? {
            exposure,
            render: ({ focus }: { focus: { blur: number } }) => {
              drawing();
              log.push(focus.blur > SHARP ? "draw soft" : "draw sharp");
            },
            dispose: () => log.push("free finish"),
          }
        : null,
  },
}));

const park = {
  update: () => {},
  setReducedMotion: () => {},
  dispose: () => log.push("free park"),
} as unknown as Ballpark;
const look = { primary: "#123456", secondary: "#ffffff", home: true, abbreviation: "HOM" };

const open = (
  signal = new AbortController().signal,
  canvas = document.createElement("canvas"),
): Promise<BroadcastScene> => {
  Object.defineProperties(canvas, { clientWidth: { value: 800 }, clientHeight: { value: 450 } });
  return BroadcastScene.create(
    {
      canvas,
      quality: "high",
      adaptive: true,
      shirtNumbers: {},
      timeOfDay: "day",
      looks: [look, look],
      identity: "rehearsal",
      baseUrl: "/",
      reducedMotion: false,
      signal,
      onProgress: (fraction) => log.push(`${fraction * 100}%`),
      onContextLost: contextLost,
    },
    { loadCharacterLibrary: null, createBallpark: async () => park },
  );
};

beforeEach(() => {
  log.length = 0;
  finished = true;
  drawing = () => {};
  building = () => {};
  contextLost.mockClear();
});

/** Reported: the picture froze for seconds right after the loading bar went away. */
it("draws a full-size picture behind the loading bar and leaves nothing of it on screen", async () => {
  await open();
  expect(log).toEqual(["90%", "build offscreen", "size 800x450", "draw soft", "clear", "100%"]);
});

it("builds for the screen where the picture is drawn straight to it", async () => {
  finished = false;
  await open();
  expect(log).toEqual(["90%", "build", "size 800x450", "draw", "clear", "100%"]);
});

it("frees everything when the rehearsal fails", async () => {
  drawing = () => {
    throw new Error("out of memory");
  };
  const canvas = document.createElement("canvas");
  await expect(open(undefined, canvas)).rejects.toThrow("out of memory");
  expect(log.filter((entry) => entry.startsWith("free")).sort()).toEqual([
    "free finish",
    "free park",
    "free renderer",
  ]);
  canvas.dispatchEvent(new Event("webglcontextlost"));
  expect(contextLost).not.toHaveBeenCalled();
});

it("does not draw for a viewer who left while shaders were being built", async () => {
  const abort = new AbortController();
  building = () => abort.abort();
  await expect(open(abort.signal)).rejects.toThrow();
  expect(log).toContain("build offscreen");
  expect(log).toContain("free finish");
  expect(log.some((entry) => entry.startsWith("draw"))).toBe(false);
});

it("keeps the stand-ins, whose shaders the players share, until the scene closes", async () => {
  const freed: string[] = [];
  const bats: unknown[] = [];
  const library = {
    create: ({ id }: { id: string }) =>
      ({
        object: new Group(),
        setBat: (direction: unknown) => bats.push(direction),
        dispose: () => freed.push(id),
      }) as unknown as Character,
  } as unknown as CharacterLibrary;
  const root = new Scene();
  const pool = new ActorPool(root, library, [look, look]);
  let inScene = 0;
  await pool.rehearse(async () => void (inScene = root.children.length));
  expect(inScene).toBe(3);
  expect(bats).toHaveLength(3);
  expect(root.children).toHaveLength(0);
  expect(freed).toEqual([]);
  pool.dispose();
  expect(freed).toHaveLength(3);
});
