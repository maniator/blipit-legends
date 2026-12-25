import type { Mesh, MeshStandardMaterial } from "three";
import { DataArrayTexture, Texture } from "three";
import { expect, it } from "vitest";

import { designFor } from "./design";
import { MeshBuilder } from "./meshBuilder";
import { ATMOSPHERES } from "./sky";
import { createSurroundings } from "./surroundings";

const home = { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" };

it("never lets the land around the park cover the field", () => {
  const builders = {
    masonry: new MeshBuilder(),
    painted: new MeshBuilder(),
    metal: new MeshBuilder(),
  };
  const { group, dispose } = createSurroundings(
    designFor("x", home),
    ATMOSPHERES.day,
    new Texture(),
    { facades: new DataArrayTexture() },
    builders,
    0.2,
  );
  const land = group.getObjectByName("land") as Mesh<never, MeshStandardMaterial>;
  // The sky is drawn at -10 and the field at 0.
  expect(land.renderOrder).toBeGreaterThan(-10);
  expect(land.renderOrder).toBeLessThan(0);
  expect(land.material.depthWrite).toBe(false);
  dispose();
});
