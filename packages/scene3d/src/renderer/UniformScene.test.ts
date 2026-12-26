import { Group, PerspectiveCamera } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SAMPLE_PLAYERS, UniformScene } from "./UniformScene";

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  return {
    ...actual,
    WebGLRenderer: class {
      shadowMap = { enabled: false, type: 0 };
      setPixelRatio = vi.fn();
      setSize = vi.fn();
      render = vi.fn();
      dispose = vi.fn();
      forceContextLoss = vi.fn();
    },
  };
});

vi.mock("./characters", () => ({
  loadCharacterLibrary: vi.fn(async () => ({
    welcome: vi.fn(),
    create: ({ id }: { id: string }) => ({
      object: new Group(),
      scale: id === "tall" ? 1.1 : 1,
      setDistance: vi.fn(),
      applyPose: vi.fn(),
      setBat: vi.fn(),
      dispose: vi.fn(),
    }),
    dispose: vi.fn(),
  })),
}));

afterEach(() => vi.unstubAllGlobals());

describe("UniformScene shots", () => {
  it("frames the face, survives resize and redressing, and restores normal framing", async () => {
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 1),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const scene = await UniformScene.create(
      document.createElement("canvas"),
      "/",
      new AbortController().signal,
      vi.fn(),
    );
    const camera = (scene as unknown as { camera: PerspectiveCamera }).camera;
    const team = {
      colors: { primary: "#000000", secondary: "#ffffff" },
      abbreviation: "ABC",
      logo: { id: "team", name: "Team", city: "City" },
    };
    scene.resize(400, 600);
    await scene.dress(team, [SAMPLE_PLAYERS[0]]);
    const normalDistance = camera.position.z;
    scene.frameOn("face");
    expect(camera.position.y).toBeCloseTo(1.695);
    expect(camera.position.z).toBeLessThan(normalDistance);
    const portraitDistance = camera.position.z;
    scene.resize(600, 400);
    expect(camera.position.z).toBeLessThanOrEqual(portraitDistance);
    await scene.dress(team, [SAMPLE_PLAYERS[0]]);
    expect(camera.position.y).toBeCloseTo(1.695);
    await scene.dress(team, [{ ...SAMPLE_PLAYERS[0], id: "tall" }]);
    expect(camera.position.y).toBeCloseTo(1.695 * 1.1);
    // Somebody taller looks taller beside the edge of the picture, and lower down is the shoes.
    scene.frameOn("whole");
    expect(camera.position.y).toBeCloseTo(0.98);
    scene.frameOn("legs");
    expect(camera.position.y).toBeCloseTo(0.42 * 1.1);
    await scene.dress(team, SAMPLE_PLAYERS);
    expect(camera.position.y).toBeCloseTo(1.35);
    scene.frameOn(undefined);
    await scene.dress(team, [SAMPLE_PLAYERS[0]]);
    expect(camera.position.y).toBeCloseTo(1.5);
    scene.dispose();
  });
});
