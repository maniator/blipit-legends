import { dugoutDoor, dugoutTunnel } from "@feat/broadcast/field/geometry";
import type { BufferAttribute } from "three";
import { Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { expect, it } from "vitest";

import { designFor } from "./design";
import { buildDugouts } from "./dugouts";
import { MeshBuilder } from "./meshBuilder";

const home = { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" };
const parts = {
  masonry: new MeshBuilder(),
  painted: new MeshBuilder(),
  metal: new MeshBuilder(),
  glow: new MeshBuilder(),
};
buildDugouts([{ ...home, home: false, abbreviation: "HAR" }, home], parts, designFor("x", home));
const material = new MeshBasicMaterial({ side: DoubleSide });
const things = Object.values(parts).map((part) => new Mesh(part.build(), material));

const doors = ([0, 1] as const).flatMap((team) =>
  (["plate", "outfield"] as const).map((door) => ({ team, door })),
);

/** People vanish behind it, so it has to be where they walk, and dark. */
it.each(doors)("has a dark doorway where team $team goes in, $door end", ({ team, door }) => {
  const { inside } = dugoutDoor(team, door);
  const { before, hidden } = dugoutTunnel(team, door);
  for (const aside of [-0.25, 0, 0.25]) {
    for (const height of [0.2, 1, 1.9]) {
      const [x, z] = [hidden[0] - before[0], hidden[1] - before[1]];
      const long = Math.hypot(x, z);
      const from = new Vector3(
        before[0] + (z / long) * aside,
        height,
        before[1] - (x / long) * aside,
      );
      const ray = new Raycaster(from, new Vector3(x, 0, z).normalize(), 0, long);
      const [hit] = ray.intersectObjects(things, false);
      expect(hit, `${aside} to the side, ${height} up`).toBeDefined();
      // Behind it there is room for a body.
      expect(long - hit!.distance).toBeGreaterThan(0.35);
      const colors = (hit!.object as Mesh).geometry.getAttribute("color") as BufferAttribute;
      const { r, g, b } = new Color().fromBufferAttribute(colors, hit!.face!.a);
      expect(Math.max(r, g, b)).toBeLessThan(0.05);
    }
  }
  // Nothing stands in the way from the opening in the rail.
  const [x, z] = [before[0] - inside[0], before[1] - inside[1]];
  const way = new Raycaster(
    new Vector3(inside[0], 0.9, inside[1]),
    new Vector3(x, 0, z).normalize(),
    0,
    Math.hypot(x, z),
  );
  expect(way.intersectObjects(things, false)).toEqual([]);
});
