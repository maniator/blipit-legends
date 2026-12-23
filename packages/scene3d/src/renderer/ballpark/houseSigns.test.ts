import type { CanvasTexture } from "three";
import { Mesh, type MeshStandardMaterial, Texture } from "three";
import { describe, expect, it, vi } from "vitest";

import { designFor } from "./design";
import { createFences } from "./fences";
import { drawHouseSign, HOUSE_SHAPE, HOUSE_SIGNS, type HouseSign } from "./houseSigns";
import { MeshBuilder } from "./meshBuilder";
import { createSignSheet, SIGN_COLUMNS, SIGN_ROWS } from "./signs";

const home = { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" };

/** Where a park hangs each of the studio's signs: the middle, length and height of the boards. */
const boardsOf = (park: string) => {
  const texture = new Texture() as CanvasTexture;
  // Every sign gets a strip of its own, so a corner tells which one it belongs to.
  const strip = (i: number) => [0, i / 10, 1, (i + 1) / 10] as const;
  const sheet = {
    texture,
    count: 4,
    house: (sign: HouseSign) => 4 + HOUSE_SIGNS.indexOf(sign),
    rect: strip,
  };
  const fences = createFences(designFor(park, home), sheet, new MeshBuilder(), new MeshBuilder());
  const mesh = fences.group.children.find(
    (child): child is Mesh =>
      child instanceof Mesh && (child.material as MeshStandardMaterial).map === texture,
  )!;
  const { position, uv } = mesh.geometry.attributes;
  const found = HOUSE_SIGNS.flatMap((sign) => {
    const [, low] = strip(sheet.house(sign));
    const quads: number[] = [];
    for (let i = 0; i < position!.count; i += 1)
      if (uv!.getY(i) > low - 0.001 && uv!.getY(i) < low + 0.101) quads.push(i);
    // Corners on a border belong to the neighbor as well; its boards are in another strip.
    const own = quads.filter((i) => {
      const first = i - (i % 4);
      return [0, 1, 2, 3].every((k) => quads.includes(first + k));
    });
    const starts = own.filter((i) => uv!.getX(i) < 0.001 && Math.abs(uv!.getY(i) - low) < 0.001);
    const ends = own.filter((i) => uv!.getX(i) > 0.999 && Math.abs(uv!.getY(i) - low) < 0.001);
    return starts.map((start, n) => {
      const end = ends[n]!;
      const [x, z] = [position!, position!].map((p, k) =>
        k ? (p.getZ(start) + p.getZ(end)) / 2 : (p.getX(start) + p.getX(end)) / 2,
      );
      const length = Math.hypot(
        position!.getX(end) - position!.getX(start),
        position!.getZ(end) - position!.getZ(start),
      );
      return { sign, x: x!, z: z!, length };
    });
  });
  fences.dispose();
  return found;
};

describe("the studio's own signs", () => {
  it("hang in the same places in every park", () => {
    const boards = boardsOf("one");
    expect(boards.map(({ sign }) => sign)).toEqual([
      "verticopolis",
      "verticopolis",
      "verticopolisPlate",
      "gumlark",
      "gumlarkSide",
      "yourAd",
    ]);
    expect(boardsOf("another")).toEqual(boards);
  });

  it("are behind the plate, on the outfield wall and by a dugout", () => {
    const [left, right, plate, gumlark, side, ad] = boardsOf("one");
    for (const board of [left, right, gumlark, ad]) expect(board!.z).toBeLessThan(-60);
    expect(Math.min(left!.x, right!.x)).toBeLessThan(-20);
    expect(Math.max(left!.x, right!.x)).toBeGreaterThan(20);
    expect(plate!.z).toBeGreaterThan(5);
    expect(Math.abs(plate!.x)).toBeLessThan(4);
    expect(side!.x).toBeGreaterThan(15);
  });

  it("are drawn in the shape of their boards", () => {
    for (const { sign, length } of boardsOf("one")) {
      const height = sign === "verticopolisPlate" ? 0.86 : sign === "gumlarkSide" ? 0.84 : 1.75;
      expect(HOUSE_SHAPE[sign] / (length / height)).toBeCloseTo(1, 1);
    }
  });

  it("have places of their own beside the sponsors", () => {
    const sheet = createSignSheet(designFor("one", home), false);
    const cells = HOUSE_SIGNS.map(sheet.house);
    expect(new Set(cells).size).toBe(HOUSE_SIGNS.length);
    expect(Math.min(...cells)).toBe(sheet.count);
    expect(Math.max(...cells)).toBeLessThan(SIGN_COLUMNS * SIGN_ROWS);
  });

  it("say what they should", () => {
    vi.stubGlobal("Path2D", class {});
    const said: string[] = [];
    const g = new Proxy({} as CanvasRenderingContext2D, {
      get: (_, name) => {
        if (name === "measureText") return (text: string) => ({ width: text.length * 60 });
        if (name === "createLinearGradient") return () => ({ addColorStop: () => {} });
        return (text: unknown) => name === "fillText" && said.push(String(text));
      },
      set: () => true,
    });
    for (const sign of HOUSE_SIGNS) drawHouseSign(g, sign, [0, 0, 1024, 227]);
    expect(said.join(" ")).toContain("YOUR AD COULD BE HERE hello@gumlark.com");
    expect(said.filter((text) => text === "VERTICO")).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});
