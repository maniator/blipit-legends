import { readFileSync } from "node:fs";
import path from "node:path";
import { Texture, TextureLoader, Vector3 } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import REST from "../../motion/skeletonRest.json";
import { type CharacterAssets, loadCharacterAssets, type PartGeometry } from "./assets";

const FOLDER = path.resolve("public/broadcast/characters");
let assets: CharacterAssets;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  assets = await loadCharacterAssets({ quality: "high", baseUrl: "/", faces: ["male-adult-01"] }); // prettier-ignore
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface Edge {
  length: number;
  middle: Vector3;
  /** The way each face beside it looks. */
  faces: Vector3[];
}

/** Edges by their place in space, so that both sides of a texture seam count as one. */
const edgesOf = ({ index, position }: PartGeometry): Edge[] => {
  const at = (i: number) => new Vector3().fromArray(position, i * 3);
  const name = (v: Vector3) => v.toArray().map((n) => Math.round(n * 2000)).join(); // prettier-ignore
  const edges = new Map<string, Edge>();
  for (let i = 0; i < index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => at(index[i + k]));
    const [a, b, c] = corners;
    const facing = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    corners.forEach((from, k) => {
      const to = corners[(k + 1) % 3];
      const key = [name(from), name(to)].sort().join("|");
      const middle = from.clone().add(to).multiplyScalar(0.5);
      const edge = edges.get(key) ?? { length: from.distanceTo(to), middle, faces: [] };
      edge.faces.push(facing);
      edges.set(key, edge);
    });
  }
  return [...edges.values()];
};
const sum = (edges: Edge[], of: (edge: Edge) => number) => edges.reduce((n, e) => n + of(e), 0);

describe("the catcher's protection", () => {
  /** The folded rim stood 5 mm clear of the plate it belongs to, and the pants shone through. */
  it.each([
    ["shin_guard", "near", 3.4],
    ["shin_guard", "mid", 3.4],
    ["shin_guard", "far", 2.5],
    ["chest_protector", "near", 6],
    ["chest_protector", "mid", 6],
    ["chest_protector", "far", 6],
  ] as const)("%s has no slit along its edge, %s", (name, level, most) => {
    const open = edgesOf(assets.levels.get(level)!.get(name)!).filter((e) => e.faces.length === 1);
    // Only the inside of the rim is open, against the clothes. With the slit it was three times as much.
    expect(sum(open, (e) => e.length)).toBeLessThan(most);
  });
});

describe("sleeves", () => {
  /** They hung open like bells, with ends that ran up and down. */
  it.each(["near", "mid", "far"] as const)("fit the arm and end straight, %s", (level) => {
    const { upperarm_l, lowerarm_l } = REST.bones;
    const [from, to] = [upperarm_l, lowerarm_l].map(({ position }) =>
      new Vector3().fromArray(position),
    );
    const arm = to.clone().sub(from);
    const jersey = assets.levels.get(level)!.get("jersey")!;
    for (const side of [-1, 1]) {
      const ends = edgesOf(jersey).filter(
        ({ middle: { x, y }, faces }) => faces.length === 1 && x * side > 0.25 && y > 1.1,
      );
      // Around an upper arm of about 32 cm; it was 48.
      const round = sum(ends, (e) => e.length);
      expect(round).toBeGreaterThan(0.33);
      expect(round).toBeLessThan(0.4);
      const along = ends.map(
        ({ middle: { x, y, z } }) =>
          new Vector3(Math.abs(x), y, z).sub(from).dot(arm) / arm.lengthSq(),
      );
      expect(Math.max(...along) - Math.min(...along)).toBeLessThan(0.03);
    }
  });
});

describe("pants", () => {
  const PANTS = ["pants", "pants_high"];

  /** The cloth solver crumples what is caught between the legs: it looked like a knot. */
  it.each(PANTS)("%s have no knot between the legs", (name) => {
    const between = edgesOf(assets.levels.get("near")!.get(name)!).filter(
      ({ middle: { x, y }, faces }) =>
        Math.abs(x) < 0.05 && y > 0.8 && y < 0.93 && faces.length > 1,
    );
    const bend = sum(between, ({ length, faces: [a, b] }) => a.angleTo(b) * length);
    const degrees = ((bend / sum(between, (e) => e.length)) * 180) / Math.PI;
    expect(degrees).toBeLessThan(40);
    expect(between.length).toBeGreaterThan(20);
  });

  it.each(PANTS)("%s part in a point: no cloth hangs between the legs below it", (name) => {
    const between = edgesOf(assets.levels.get("near")!.get(name)!)
      .filter(({ middle: { x } }) => Math.abs(x) < 0.01)
      .map(({ middle }) => middle.y);
    expect(between.length).toBeGreaterThan(5);
    expect(Math.min(...between)).toBeGreaterThan(0.8);
  });

  /** Shoes came through the cloth at the heels, in green spots on white. */
  it("cover the heel of the shoe", () => {
    const SECTORS = 8;
    /** How far a part reaches out around the back of the left foot, by direction. */
    const reach = (name: string): number[] => {
      const { position, count } = assets.levels.get("near")!.get(name)!;
      const far = Array.from({ length: SECTORS }, () => 0);
      for (let i = 0; i < count; i++) {
        const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
        const [side, back] = [x - 0.21, -z];
        if (x < 0 || back < 0.02 || y < 0.045 || y > 0.1) continue;
        const sector = Math.min(
          SECTORS - 1,
          Math.floor((Math.atan2(back, side) / Math.PI) * SECTORS),
        );
        far[sector] = Math.max(far[sector], Math.hypot(side, back));
      }
      return far;
    };
    const cloth = reach("pants");
    const room = reach("shoe").flatMap((shoe, i) => (shoe && cloth[i] ? [cloth[i] - shoe] : []));
    expect(room.length).toBeGreaterThan(2);
    expect(Math.min(...room)).toBeGreaterThan(0.006);
  });
});
