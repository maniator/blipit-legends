import type { BufferGeometry, CanvasTexture, Group, Mesh } from "three";
import { Texture, Vector3 } from "three";
import { expect, it } from "vitest";

import { buildBowl } from "./bowl";
import { designFor, MOWINGS, type ParkDesign } from "./design";
import { createFences } from "./fences";
import { createLandmark } from "./landmarks";
import { distanceToWall } from "./layout";
import { MeshBuilder } from "./meshBuilder";
import type { SignSheet } from "./signs";
import { ATMOSPHERES } from "./sky";

/** Asked for by the owner: a look of its own for each team's park, and the same fences in all. */
const look = (primary: string, secondary = "#f4efe4") => ({
  primary,
  secondary,
  home: true,
  abbreviation: "HOM",
});
const RIVERSIDE = look("#0f6b73", "#f0b323");
const LAKEWOOD = look("#0b2a5b", "#c8102e");

const parks = Array.from({ length: 300 }, (_, i) => designFor(`team-${i}`, RIVERSIDE));
/** One of each kind. */
const kinds = [...new Map(parks.map((park) => [park.landmark, park])).values()];

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! ** 2.2 + 0.7152 * g! ** 2.2 + 0.0722 * b! ** 2.2;
};

it("gives the two demo teams the same parks on every device", () => {
  // From their ids and colors alone. If this changes, everybody's demo parks change with it.
  const summary = ({ name, landmark, mowing, seat, wall }: ParkDesign) =>
    [name, landmark, mowing, seat, wall].join(", ");
  expect(summary(designFor("ct_demo_riv", RIVERSIDE))).toMatchInlineSnapshot(
    `"Cannery Field, cannery, checker, #106a72, #24573f"`,
  );
  expect(summary(designFor("ct_demo_lak", LAKEWOOD))).toMatchInlineSnapshot(
    `"Mill Creek Stadium, watermill, stripes, #0d2a59, #3a3f44"`,
  );
  expect(designFor("ct_demo_riv", RIVERSIDE)).toEqual(designFor("ct_demo_riv", RIVERSIDE));
});

it("has ten kinds of places, and hardly ever the same park twice in a league", () => {
  expect(kinds).toHaveLength(10);
  expect(new Set(parks.map(({ mowing }) => mowing))).toEqual(new Set(MOWINGS));
  const looks = (from: number) =>
    parks.slice(from, from + 30).map((p) => [p.name, p.mowing, p.wall, p.clay].join());
  for (let from = 0; from < 300; from += 30) expect(new Set(looks(from)).size).toBeGreaterThan(28);
});

it("names each park for what stands beyond its outfield", () => {
  for (const { name, landmark } of parks) {
    if (name.startsWith("Harbor ")) expect(landmark).toBe("lighthouse");
    if (name.startsWith("Orchard ")) expect(landmark).toBe("barn");
  }
});

it("paints the seats in the club's color, and never a pale one", () => {
  expect(designFor("a", look("#c8102e")).seat).not.toBe(designFor("a", look("#0b2a5b")).seat);
  // A club in white and red sits in red.
  expect(designFor("a", look("#ffffff", "#c8102e")).seat).toBe(
    designFor("a", look("#c8102e")).seat,
  );
  for (const color of ["#ffffff", "#000000", "#ffff66", "#88ccff", "#777777"])
    expect(luminance(designFor("a", look(color, color)).seat), color).toBeLessThan(0.3);
});

it("keeps every fence dark enough to see the ball in front of it", () => {
  for (const { wall } of parks) expect(luminance(wall), wall).toBeLessThan(0.12);
});

const positions = (geometry: BufferGeometry) => [...geometry.getAttribute("position").array];

it("has the same fences and stands everywhere", () => {
  const sheet: SignSheet = {
    texture: new Texture() as CanvasTexture,
    rect: () => [0, 0, 1, 1],
    count: 4,
    house: () => 0,
    calm: [],
  };
  const built = kinds.map((design) => {
    const parts = {
      masonry: new MeshBuilder(),
      painted: new MeshBuilder(),
      metal: new MeshBuilder(),
      glow: new MeshBuilder(),
    };
    buildBowl(parts, design);
    createFences(design, sheet, parts.painted, parts.metal).dispose();
    return Object.values(parts).map((part) => positions(part.build()));
  });
  for (const park of built.slice(1)) expect(park).toEqual(built[0]);
});

const cornersOf = (group: Group): Vector3[] =>
  group.children.flatMap((child) => {
    const at = (child as Mesh).geometry.getAttribute("position");
    return Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i));
  });

it.each(kinds.map((design) => [design.landmark, design] as const))(
  "puts the %s well outside the park, where the cameras behind the plate can see it",
  (_, design) => {
    const { group, dispose } = createLandmark(design, ATMOSPHERES.night);
    const corners = cornersOf(group);
    expect(corners.length).toBeGreaterThan(50);
    expect(corners.every(({ x, y, z }) => [x, y, z].every(Number.isFinite))).toBe(true);
    // Behind the seats: nobody can hit a ball there, and no camera or fan is inside it.
    const nearest = Math.min(...corners.map(({ x, z }) => -distanceToWall(x, z)));
    expect(nearest).toBeGreaterThan(35);
    // Over the seats in right-center, as seen from the camera high behind the plate.
    const eye = new Vector3(0, 17.5, 35.4);
    const seats = { distance: 35.4 + 135, height: 13 };
    const over = Math.max(
      ...corners.map((corner) => {
        const metres = Math.hypot(corner.x - eye.x, corner.z - eye.z);
        return (corner.y - eye.y) / metres - (seats.height - eye.y) / seats.distance;
      }),
    );
    expect(over).toBeGreaterThan(0.09);
    dispose();
  },
);
