import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import { REST_SKELETON, solvePose } from "@blipit/scene3d/motion";
import { loadCharacterLibrary } from "@blipit/scene3d/renderer/characters";
import { loadCharacterAssets } from "@blipit/scene3d/renderer/characters/assets";
import { publicFile } from "@blipit/scene3d/publicFiles";
import { sampleActor, sampleBall, toLocal } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { SkinnedMesh } from "three";
import { Texture, TextureLoader, Triangle, Vector3 } from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { filmGame, label } from "./games.testHelper";

const FILES = publicFile("broadcast/characters");
const FULL = { quality: "high", baseUrl: "/" } as const;
/** Metres of leather that may sink into the ball, and of air that may show around it. */
const SUNK = 0.005;
const LOOSE = 0.02;

let game: PlayScript[] = [];
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FILES, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  game = [...filmGame(42), ...filmGame(43)];
}, 300_000);
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Reported: the ball seems to glitch through the glove, on the pitcher and the catcher. */
it.each([
  ["pitcher", "P", "glove"],
  ["catcher", "C", "mitt"],
  ["shortstop", "SS", "glove"],
] as const)(
  "holds the ball in the pocket: %s",
  async (_, role, part) => {
    const [library, assets] = [await loadCharacterLibrary(FULL), await loadCharacterAssets(FULL)];
    const parts = assets.levels.get("near")!;
    const gaps: { gap: number; name: string }[] = [];
    for (const script of game) {
      const held = script.ball.find(
        (s) => s.kind === "held" && s.by === role && s.hand === "glove",
      );
      const track = script.actors.find((a) => a.role === role);
      if (!held || !track || gaps.length === 8) continue;
      // Some plays end with the ball just arriving.
      if (Math.min(held.t1, script.duration) - held.t0 < 0.3) continue;
      const character = library.create({
        id: role,
        kind: "player",
        look: { primary: "#14305e", secondary: "#c8102e", home: true, abbreviation: "HOM" },
        jerseyName: "",
        jerseyNumber: "1",
        head: part === "mitt" ? "mask" : "cap",
        glove: part === "mitt" ? "mitt" : "field",
        throws: track.throws,
        catcherGear: part === "mitt",
      });
      character.setDistance(1);
      const t = (held.t0 + Math.min(held.t1, script.duration)) / 2;
      const { root, scale, pose } = sampleActor(track, t);
      character.applyPose(solvePose(pose, REST_SKELETON));
      character.object.updateMatrixWorld(true);
      const ball = new Vector3(...toLocal(root, scale, sampleBall(script, t)!));
      // Clothes and gear are one mesh. Only a catcher wears anything listed after the glove.
      const kit = character.object.children.find(
        (child) => (child as SkinnedMesh).geometry?.hasAttribute("decal") && child.visible,
      ) as SkinnedMesh;
      const after = part === "mitt" ? ["chest_protector", "shin_guard", "shin_guard"] : [];
      const count = (name: string) => parts.get(name)!.index.length;
      const end = kit.geometry.index!.count - after.reduce((sum, name) => sum + count(name), 0);
      let nearest = Infinity;
      const corner = (i: number) =>
        kit.getVertexPosition(kit.geometry.index!.getX(i), new Vector3());
      const [triangle, point] = [new Triangle(), new Vector3()];
      for (let i = end - count(part); i < end; i += 3) {
        triangle.set(corner(i), corner(i + 1), corner(i + 2));
        nearest = Math.min(nearest, triangle.closestPointToPoint(ball, point).distanceTo(ball));
      }
      gaps.push({ gap: nearest * scale - BALL_RADIUS, name: label(script, role, t) });
      character.dispose();
    }
    library.dispose();
    expect(gaps.length).toBeGreaterThan(role === "SS" ? 0 : 7);
    expect(gaps.filter(({ gap }) => gap < -SUNK || gap > LOOSE)).toEqual([]);
  },
  300_000,
);
