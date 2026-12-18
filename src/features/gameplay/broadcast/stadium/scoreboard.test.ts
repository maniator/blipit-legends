import { Group, Mesh, PlaneGeometry, Texture, TextureLoader, Vector3 } from "three";
import { afterEach, expect, it, vi } from "vitest";

import { outfieldArc, outsideNormal } from "./geometry";
import { createMaterials } from "./materials";
import { createScoreboard } from "./scoreboard";

afterEach(() => vi.restoreAllMocks());

it("keeps both edges of each distance sign in front of the adjacent fence pads", async () => {
  const fillText = vi.fn();
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillRect: vi.fn(),
    fillText,
  } as unknown as CanvasRenderingContext2D);
  const group = new Group();
  createScoreboard(group, await createMaterials("low"));
  const signs = group.children.filter(
    (child) =>
      child instanceof Mesh && child.geometry instanceof PlaneGeometry && child.position.y < 3,
  );
  expect(signs).toHaveLength(3);
  expect(fillText.mock.calls.slice(-3).map(([text]) => text)).toEqual(["315", "400", "315"]);
  const arc = outfieldArc();
  for (const sign of signs) {
    for (const edge of [-1.2, 1.2]) {
      const p = sign.localToWorld(new Vector3(edge, 0, 0));
      for (let i = 1; i < arc.length; i++) {
        const a = arc[i - 1];
        const normal = outsideNormal(a, arc[i]);
        const clearance = normal.x * (a.x - p.x) + normal.z * (a.z - p.z);
        // The deepest seam projects 0.199 m inside the unpadded outline.
        expect(clearance).toBeGreaterThan(0.205);
      }
    }
  }
});
