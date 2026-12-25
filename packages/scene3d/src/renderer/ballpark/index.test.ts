import { Scene, Texture, type WebGLRenderer } from "three";
import { expect, it, vi } from "vitest";

import type { TeamLook } from "../types";
import { loadFieldLogos } from "./fieldLogos";
import { createGround } from "./ground";
import { createBallpark } from "./index";

const STOP = new Error("The rest of the park is not needed here");

vi.mock("./crowd/library", () => ({ loadCrowd: async () => ({ dispose: () => {} }) }));
vi.mock("./photos", () => ({ loadPhotos: async () => ({ sky: null, dispose: () => {} }) }));
vi.mock("./lighting", () => ({ createLighting: () => ({ dispose: () => {} }) }));
vi.mock("./fieldLogos");
vi.mock("./ground");

const look = (abbreviation: string, home: boolean): TeamLook => ({
  primary: "#123456",
  secondary: "#ffffff",
  abbreviation,
  home,
});

it("paints the logo of the home team, not of the visitors, on the field", async () => {
  const logos = new Texture();
  const freed = vi.spyOn(logos, "dispose");
  vi.mocked(loadFieldLogos).mockResolvedValue(logos);
  vi.mocked(createGround).mockImplementation(() => {
    throw STOP;
  });
  const [away, home] = [look("AWY", false), look("HOM", true)];
  const drawFieldLogo = async () => "<svg/>";
  const opening = createBallpark({
    scene: new Scene(),
    renderer: { capabilities: { getMaxAnisotropy: () => 8 } } as unknown as WebGLRenderer,
    quality: "medium",
    timeOfDay: "day",
    teams: [away, home],
    identity: "x",
    baseUrl: "/",
    drawFieldLogo,
  });
  await expect(opening).rejects.toBe(STOP);
  expect(loadFieldLogos).toHaveBeenCalledExactlyOnceWith(home, {
    quality: "medium",
    anisotropy: 8,
    draw: drawFieldLogo,
  });
  expect(vi.mocked(createGround).mock.calls[0][1].logos).toBe(logos);
  expect(freed).toHaveBeenCalledOnce();
});
